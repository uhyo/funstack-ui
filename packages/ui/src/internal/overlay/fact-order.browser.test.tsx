// The order of the facts of one gesture (#295, overlay-open-state.md 3.9.2.1, 3.9.16.2.1), with
// real input in Chromium, Firefox and WebKit: a popover part tells its fact at its closing
// `beforetoggle`, synchronously inside the hide, so the popover parts one gesture closes report
// innermost first and before any dialog, in every engine, with no engine branch. Plus the end of
// the hide at the `toggle` (the CSS exit holds the content, a refused fact is shown again) and a
// non-button Trigger pressed while open (3.9.2.2). One shared log per row: both `onOpenChange`
// handlers, or an `EventLogProvider` for JS-free Roots. The grouped Escape (no user activation)
// is in close-watcher-group.browser.test.tsx; a right-click in outside-press.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Activity, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { centre, mouse, touch } from "../../__tests__/browser-commands.js";
import {
  addStyle,
  flushFor,
  onCleanup,
  quietPeriod,
  settle,
} from "../../__tests__/browser-helpers.js";
import { user } from "../../__tests__/browser-user.js";
import { browserName } from "../../__tests__/engine.js";
import { addExitStyle, finishExit, watchExit } from "../../__tests__/overlay-browser-suite.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { EventLogProvider } from "../../event-log/index.js";
import type { EventLogEntry } from "../../event-log/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { Popover } from "../../popover/index.js";

const byId = (id: string) => screen.getByTestId(id);
const shown = (id: string) => {
  const element = byId(id);
  return element.hasAttribute("popover")
    ? element.matches(":popover-open")
    : (element as HTMLDialogElement).open;
};

/** A shared log of closes, `[component, reason]`, in the order they were told. */
function closes() {
  const order: [string, string][] = [];
  const handler =
    (name: string) =>
    (open: boolean, details: { readonly reason: string }): void => {
      if (!open) order.push([name, details.reason]);
    };
  return { order, handler };
}

beforeEach(() => {
  const suppress = (event: MouseEvent) => event.preventDefault();
  window.addEventListener("contextmenu", suppress);
  onCleanup(() => window.removeEventListener("contextmenu", suppress));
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

/** The inner popover parts of the Dialog stack rows, each with its own `onOpenChange`. */
const insides: readonly (readonly [string, (onOpenChange: Handler) => ReactNode])[] = [
  [
    "Popover",
    (onOpenChange) => (
      <Popover.Root defaultOpen onOpenChange={onOpenChange}>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup data-testid="inner" aria-label="Filters">
          filters
        </Popover.Popup>
      </Popover.Root>
    ),
  ],
  [
    "Menu",
    (onOpenChange) => (
      <Menu.Root defaultOpen onOpenChange={onOpenChange}>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Popup data-testid="inner">
          <Menu.Item>Rename</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
  ],
  [
    "Combobox",
    (onOpenChange) => (
      <Combobox.Root defaultOpen onOpenChange={onOpenChange}>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input />
        <Combobox.Popup data-testid="inner">
          <Combobox.List>
            <Combobox.Option value="fr">France</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  ],
  [
    "MultiSelect",
    (onOpenChange) => (
      <MultiSelect.Root defaultOpen onOpenChange={onOpenChange}>
        <MultiSelect.Label>Toppings</MultiSelect.Label>
        <MultiSelect.Trigger>
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="inner">
          <MultiSelect.List>
            <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  ],
];

type Handler = (open: boolean, details: { readonly reason: string }) => void;

function DialogStack({
  inside,
  onDialog,
  modal = true,
  closedBy = false,
}: {
  inside: ReactNode;
  onDialog: Handler;
  modal?: boolean;
  closedBy?: boolean;
}) {
  return (
    <>
      <div data-testid="outside" />
      <Dialog.Root defaultOpen modal={modal} onOpenChange={onDialog}>
        <Dialog.Trigger>Edit</Dialog.Trigger>
        <Dialog.Popup
          data-testid="dialog"
          aria-label="Edit"
          lightDismiss
          experimental_closedBy={closedBy}
        >
          {inside}
        </Dialog.Popup>
      </Dialog.Root>
    </>
  );
}

describe("the facts of one gesture: popover parts innermost first, then dialogs (#295)", () => {
  for (const [name, inner] of insides) {
    it(`a ${name} inside a modal lightDismiss Dialog, a click outside both: ${name}, then Dialog`, async () => {
      const { order, handler } = closes();
      render(<DialogStack inside={inner(handler(name))} onDialog={handler("Dialog")} />);
      await settle(() => expect(shown("inner")).toBe(true));
      await clickOutside();
      await settle(() => expect(order).toHaveLength(2));
      expect(order).toEqual([
        [name, "dismiss"],
        ["Dialog", "dismiss"],
      ]);
    });
  }

  it("a controlled Popover inside a modal lightDismiss Dialog: Popover, then Dialog", async () => {
    const { order, handler } = closes();
    function Controlled() {
      return (
        <DialogStack
          onDialog={handler("Dialog")}
          inside={<ControlledPopover onOpenChange={handler("Popover")} />}
        />
      );
    }
    render(<Controlled />);
    await settle(() => expect(shown("inner")).toBe(true));
    await clickOutside();
    await settle(() => expect(order).toHaveLength(2));
    expect(order).toEqual([
      ["Popover", "dismiss"],
      ["Dialog", "dismiss"],
    ]);
  });

  for (const closedBy of [false, true]) {
    for (const modal of [true, false]) {
      it(`a Popover inside a ${modal ? "modal" : "non-modal"} lightDismiss Dialog${closedBy ? " (experimental_closedBy)" : ""}, a click outside: Popover, then Dialog`, async () => {
        const { order, handler } = closes();
        render(
          <DialogStack
            modal={modal}
            closedBy={closedBy}
            onDialog={handler("Dialog")}
            inside={insides[0]![1](handler("Popover"))}
          />,
        );
        await settle(() => expect(shown("inner")).toBe(true));
        await clickOutside();
        await settle(() => expect(order).toHaveLength(2));
        expect(order).toEqual([
          ["Popover", "dismiss"],
          ["Dialog", "dismiss"],
        ]);
      });
    }
  }

  for (const button of ["right", "middle"] as const) {
    it(`a Popover inside a non-modal Dialog, a ${button}-click outside both: Popover, then Dialog (#292)`, async () => {
      const { order, handler } = closes();
      render(
        <DialogStack
          modal={false}
          onDialog={handler("Dialog")}
          inside={insides[0]![1](handler("Popover"))}
        />,
      );
      await settle(() => expect(shown("inner")).toBe(true));
      await clickOutside(button);
      await settle(() => expect(order).toHaveLength(2));
      expect(order).toEqual([
        ["Popover", "dismiss"],
        ["Dialog", "dismiss"],
      ]);
    });
  }

  it("a Menu with an open submenu inside a Popover, a click outside all: submenu, Menu, Popover", async () => {
    const { order, handler } = closes();
    render(
      <>
        <div data-testid="outside" />
        <Popover.Root defaultOpen onOpenChange={handler("Popover")}>
          <Popover.Trigger>Tools</Popover.Trigger>
          <Popover.Popup data-testid="outer" aria-label="Tools">
            <Menu.Root defaultOpen onOpenChange={handler("Menu")}>
              <Menu.Trigger>Actions</Menu.Trigger>
              <Menu.Popup data-testid="menu">
                <Menu.Item>Rename</Menu.Item>
                <Menu.Root defaultOpen onOpenChange={handler("submenu")}>
                  <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
                  <Menu.Popup data-testid="sub">
                    <Menu.Item>Inbox</Menu.Item>
                  </Menu.Popup>
                </Menu.Root>
              </Menu.Popup>
            </Menu.Root>
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await settle(() => expect(shown("sub")).toBe(true));
    await clickOutside();
    await settle(() => expect(order).toHaveLength(3));
    expect(order).toEqual([
      ["submenu", "dismiss"],
      ["Menu", "dismiss"],
      ["Popover", "dismiss"],
    ]);
  });

  // Conventions 16.6 item 3: JS-free mode logs a popover's close at its closing `beforetoggle`
  // too, so the log has library mode's order.
  for (const dialogMode of ["library", "JS-free"] as const) {
    it(`a JS-free Popover inside a ${dialogMode} Dialog, under a provider, a click outside both: the Popover's close, then the Dialog's`, async () => {
      const log = vi.fn<(entry: EventLogEntry) => void>();
      const rootProps = dialogMode === "library" ? { defaultOpen: false } : {};
      render(
        <EventLogProvider onEvent={log}>
          <div data-testid="outside" />
          <Dialog.Root {...rootProps}>
            <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
            <Dialog.Popup data-testid="dialog" aria-label="Edit" lightDismiss>
              <Popover.Root>
                <Popover.Trigger data-testid="inner-trigger">Filters</Popover.Trigger>
                <Popover.Popup data-testid="inner" aria-label="Filters">
                  filters
                </Popover.Popup>
              </Popover.Root>
            </Dialog.Popup>
          </Dialog.Root>
        </EventLogProvider>,
      );
      await user.click(byId("trigger"));
      await settle(() => expect(shown("dialog")).toBe(true));
      await user.click(byId("inner-trigger"));
      await settle(() => expect(shown("inner")).toBe(true));
      log.mockClear();
      await clickOutside();
      await settle(() => expect(shown("dialog")).toBe(false));
      await quietPeriod(100, "a late entry");
      expect(log.mock.calls.map(([e]) => [e.component, e.kind, e.value, e.reason])).toEqual([
        ["Popover", "fact", false, "dismiss"],
        ["Dialog", "fact", false, "dismiss"],
      ]);
    });
  }
  // A Dialog inside a Popover that one press closes with it (#303): every engine reports the
  // Popover, then the Dialog; the rows are in dialog/dialog-close-kept.browser.test.tsx.
});

function ControlledPopover({ onOpenChange }: { onOpenChange: Handler }) {
  const [open, setOpen] = useState(true);
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next, details) => {
        setOpen(next);
        onOpenChange(next, details);
      }}
    >
      <Popover.Trigger>Filters</Popover.Trigger>
      <Popover.Popup data-testid="inner" aria-label="Filters">
        filters
      </Popover.Popup>
    </Popover.Root>
  );
}

describe("the end of the hide at the toggle (#295, conventions 3.9.3, 3.9.4)", () => {
  function Single({
    onOpenChange,
    transition,
    refuse = false,
  }: {
    onOpenChange?: Handler;
    transition?: boolean;
    refuse?: boolean;
  }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <input data-testid="field" aria-label="Field" />
        <Popover.Root
          open={open}
          openChangeAction={(next) => setOpen(next)}
          onOpenChange={(next, details) => {
            onOpenChange?.(next, details);
            if (!refuse) setOpen(next);
          }}
        >
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup
            data-testid="popup"
            aria-label="Filters"
            className="held-exit"
            transition={transition ? "none" : undefined}
          >
            <span data-testid="content">content</span>
          </Popover.Popup>
        </Popover.Root>
      </>
    );
  }
  const content = () => screen.queryByTestId("content");

  for (const transition of [false, true]) {
    it(`Escape with a CSS exit${transition ? " and transition" : ""}: told while shown and mounted; the content stays while the exit runs (none in Firefox)`, async () => {
      addExitStyle("held-exit", "60s", { openPseudo: ":popover-open", instantEnter: true });
      const atFact: [boolean, boolean][] = [];
      render(
        <Single
          transition={transition}
          onOpenChange={() =>
            atFact.push([byId("popup").matches(":popover-open"), content() !== null])
          }
        />,
      );
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      const watched = watchExit(byId("popup"), "toggle");
      // Whether the content left the popup before the exit ended (the fact's commit must not
      // unmount it: the exit would animate an empty popup).
      let removedEarly = false;
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.removedNodes) {
            if (node instanceof Element && node.matches("[data-testid=content]"))
              removedEarly = true;
          }
        }
      });
      observer.observe(byId("popup"), { childList: true, subtree: true });
      onCleanup(() => observer.disconnect());
      await user.keyboard("{Escape}");
      expect(atFact).toEqual([[true, true]]);
      let animations: Animation[] = [];
      await act(async () => {
        animations = await watched;
      });
      if (browserName === "chromium") expect(animations.length).toBeGreaterThan(0);
      if (animations.length > 0) {
        expect(content()).not.toBeNull();
        for (const record of observer.takeRecords()) {
          for (const node of record.removedNodes) {
            if (node instanceof Element && node.matches("[data-testid=content]"))
              removedEarly = true;
          }
        }
        expect(removedEarly).toBe(false);
        await finishExit(animations);
      }
      await settle(() => expect(content()).toBeNull());
    });
  }

  it("a controlled parent that refuses, with a CSS exit: told once, shown again at the end of the hide, focus not moved", async () => {
    addExitStyle("held-exit", "60s", { openPseudo: ":popover-open", instantEnter: true });
    const fact = vi.fn<Handler>();
    render(<Single refuse onOpenChange={fact} />);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    await user.keyboard("{Escape}");
    expect(fact).toHaveBeenCalledTimes(1);
    // Shown again in the task of the `toggle`, not when the 60 s exit ends.
    await settle(() => expect(shown("popup")).toBe(true), 1000);
    expect(byId("trigger")).toHaveFocus();
    expect(fact).toHaveBeenCalledTimes(1);
    expect(content()).not.toBeNull();
  });

  // Conventions 3.9.4, the Popup's own write at the end of the hide: hidden before the `toggle`
  // of its show (the `shown` mirror never became `true`, so the `toggle` changes no state) while
  // a CSS exit runs (the hold is not released). Without that write the re-show would wait for
  // the end of the exit. Firefox runs no exit: there the hold ends at once.
  it("a refused fact on a popup hidden before the toggle of its show, with a CSS exit: shown again right after the toggle", async () => {
    addExitStyle("held-exit", "60s", { openPseudo: ":popover-open", instantEnter: true });
    const fact = vi.fn<Handler>();
    let setOpen: (open: boolean) => void = () => {};
    function Refusing() {
      const [open, set] = useState(false);
      setOpen = set;
      return (
        <Popover.Root open={open} onOpenChange={fact}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters" className="held-exit">
            <span data-testid="content">content</span>
          </Popover.Popup>
        </Popover.Root>
      );
    }
    render(<Refusing />);
    const popup = byId("popup");
    let toggles = 0;
    popup.addEventListener("toggle", () => toggles++);
    // One task: the show (in the commit of the open, which may follow the urgent one: the
    // content renders deferred), a style and layout read (the shown style is the exit's start),
    // then the hide, in the microtask after the show, before its `toggle` task.
    let hiddenEarly = false;
    popup.addEventListener(
      "beforetoggle",
      (event) => {
        if ((event as ToggleEvent).newState !== "open") return;
        queueMicrotask(() => {
          popup.getBoundingClientRect();
          popup.hidePopover();
          hiddenEarly = toggles === 0;
        });
      },
      { once: true },
    );
    flushSync(() => setOpen(true));
    await settle(() => expect(fact).toHaveBeenCalledTimes(1), 1000);
    expect(hiddenEarly).toBe(true);
    await settle(() => expect(toggles).toBeGreaterThan(0), 1000);
    // Right after the `toggle` task, long before the 60 s exit ends.
    await settle(() => expect(shown("popup")).toBe(true), 500);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("content")).not.toBeNull();
  });

  // Conventions 3.9.2.1, the same element attached again mid-hide (#295 review M1): the fact's
  // commit hides the Popup's `<Activity>` between the closing `beforetoggle` and the `toggle`, so
  // the `toggle` may reach no listener (Firefox, WebKit). The hide still ends, once, and the
  // Popover opens again after the reveal.
  it("onOpenChange that hides an Activity around the Popover: told once, and it opens again after the reveal", async () => {
    const fact = vi.fn<Handler>();
    let reveal: () => void = () => {};
    function Hiding() {
      const [visible, setVisible] = useState(true);
      reveal = () => setVisible(true);
      return (
        <Activity mode={visible ? "visible" : "hidden"}>
          <Popover.Root
            onOpenChange={(open, details) => {
              fact(open, details);
              if (!open) setVisible(false);
            }}
          >
            <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="Filters">
              content
            </Popover.Popup>
          </Popover.Root>
        </Activity>
      );
    }
    render(<Hiding />);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    await user.keyboard("{Escape}");
    await settle(() => expect(byId("trigger")).not.toBeVisible());
    await flushFor(50);
    act(() => reveal());
    await settle(() => expect(byId("trigger")).toBeVisible());
    await flushFor(50);
    expect(fact).toHaveBeenCalledTimes(1);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    expect(fact).toHaveBeenCalledTimes(1);
  });

  // #304 review N4: the same, controlled and refused, dismissed by a click outside, whose
  // microtasks run mid-hide in every engine (Playwright's Firefox defers them for Escape). The
  // Activity hide's step out leaves the hide alone, so its wait is held while the Popover is
  // hidden and ends at the reveal (the same-element replay); the refused fact is then shown again.
  it("onOpenChange that hides an Activity around the Popover, a click outside, the fact refused: told once, shown again after the reveal (#304)", async () => {
    const fact = vi.fn<Handler>();
    let reveal: () => void = () => {};
    function Hiding() {
      const [visible, setVisible] = useState(true);
      const [open, setOpen] = useState(false);
      reveal = () => setVisible(true);
      return (
        <>
          <div data-testid="outside" style={{ height: 40 }} />
          <Activity mode={visible ? "visible" : "hidden"}>
            <Popover.Root
              open={open}
              openChangeAction={setOpen}
              onOpenChange={(next, details) => {
                fact(next, details);
                if (!next) setVisible(false);
              }}
            >
              <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="popup" aria-label="Filters">
                content
              </Popover.Popup>
            </Popover.Root>
          </Activity>
        </>
      );
    }
    render(<Hiding />);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    await clickOutside();
    await settle(() => expect(byId("trigger")).not.toBeVisible());
    await flushFor(50);
    expect(shown("popup")).toBe(false);
    act(() => reveal());
    // The wait was held: the reveal's commit does not show it; the replay a timer task later
    // ends the hide, and its commit shows the refused fact again.
    expect(shown("popup")).toBe(false);
    await settle(() => expect(byId("trigger")).toBeVisible());
    await settle(() => expect(shown("popup")).toBe(true), 1000);
    await quietPeriod(100, "a second fact");
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![0]).toBe(false);
  });

  // #304: the same, with the `<Activity>` revealed again in a microtask of the fact, so the hide
  // and the reveal both commit inside the browser's hide (a click outside runs those microtasks
  // mid-hide in every engine; Escape too, except in Playwright's Firefox, whose key dispatch
  // defers them). The step out of the Activity hide must leave that hide alone: ending its wait
  // let the reveal's apply effect call `showPopover()` inside it, an `InvalidStateError` (HTML
  // "show popover" throws while any popover hide runs). Controlled and refused, the Popover is
  // shown again after the `toggle`; adopted, it stays closed and opens again.
  for (const gesture of ["a click outside", "Escape"] as const) {
    for (const refused of [true, false]) {
      it(`onOpenChange that hides an Activity and reveals it in a microtask, ${gesture}${refused ? ", the fact refused" : ""}: no error, told once (#304)`, async () => {
        const errors: unknown[] = [];
        const onError = (event: ErrorEvent) => {
          errors.push(event.error);
          event.preventDefault();
        };
        window.addEventListener("error", onError);
        onCleanup(() => window.removeEventListener("error", onError));
        const fact = vi.fn<Handler>();
        function Flash() {
          const [visible, setVisible] = useState(true);
          const [open, setOpen] = useState(false);
          return (
            <>
              <div data-testid="outside" style={{ height: 40 }} />
              <Activity mode={visible ? "visible" : "hidden"}>
                <Popover.Root
                  open={open}
                  openChangeAction={setOpen}
                  onOpenChange={(next, details) => {
                    fact(next, details);
                    if (next) return;
                    if (!refused) setOpen(false);
                    setVisible(false);
                    queueMicrotask(() => setVisible(true));
                  }}
                >
                  <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
                  <Popover.Popup data-testid="popup" aria-label="Filters">
                    content
                  </Popover.Popup>
                </Popover.Root>
              </Activity>
            </>
          );
        }
        render(<Flash />);
        await user.click(byId("trigger"));
        await settle(() => expect(shown("popup")).toBe(true));
        if (gesture === "Escape") await user.keyboard("{Escape}");
        else await clickOutside();
        await settle(() => expect(fact).toHaveBeenCalledTimes(1));
        await settle(() => expect(shown("popup")).toBe(refused), 1000);
        await quietPeriod(150, "a second fact, a late show or hide, an error");
        expect(errors).toEqual([]);
        expect(fact).toHaveBeenCalledTimes(1);
        expect(fact.mock.calls[0]![0]).toBe(false);
        expect(shown("popup")).toBe(refused);
        if (refused) return;
        await user.click(byId("trigger"));
        await settle(() => expect(shown("popup")).toBe(true));
        expect(fact).toHaveBeenCalledTimes(1);
      });
    }
  }

  for (const modal of [true, false]) {
    it(`a Popover inside a keepMounted lightDismiss ${modal ? "modal" : "non-modal"} Dialog, a click outside both: Popover, then Dialog; both open again`, async () => {
      const { order, handler } = closes();
      render(
        <>
          <div data-testid="outside" />
          <Dialog.Root defaultOpen modal={modal} onOpenChange={handler("Dialog")}>
            <Dialog.Trigger data-testid="dialog-trigger">Edit</Dialog.Trigger>
            <Dialog.Popup data-testid="dialog" aria-label="Edit" lightDismiss keepMounted>
              <Popover.Root defaultOpen onOpenChange={handler("Popover")}>
                <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
                <Popover.Popup data-testid="inner" aria-label="Filters">
                  content
                </Popover.Popup>
              </Popover.Root>
            </Dialog.Popup>
          </Dialog.Root>
        </>,
      );
      await settle(() => expect(shown("inner")).toBe(true));
      await clickOutside();
      await settle(() => expect(order).toHaveLength(2));
      expect(order).toEqual([
        ["Popover", "dismiss"],
        ["Dialog", "dismiss"],
      ]);
      await settle(() => expect(shown("dialog")).toBe(false));
      await flushFor(50);
      await user.click(byId("dialog-trigger"));
      await settle(() => expect(shown("dialog")).toBe(true));
      await user.click(byId("trigger"));
      await settle(() => expect(shown("inner")).toBe(true));
      expect(order).toHaveLength(2);
    });
  }

  it("onOpenChange that moves focus out of the popup keeps it there (the platform restores none)", async () => {
    render(<Single onOpenChange={(open) => !open && byId("field").focus()} />);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    await user.keyboard("{Tab}");
    await user.keyboard("{Escape}");
    await settle(() => expect(shown("popup")).toBe(false));
    await flushFor(50);
    expect(byId("field")).toHaveFocus();
  });
});

// Conventions 3.9.2.2: a non-button Trigger pressed while open is a plain light dismiss.
describe("a non-button Trigger pressed while open (#295)", () => {
  function LinkTrigger({
    onOpenChange,
    log,
  }: {
    onOpenChange: Handler;
    log: (e: EventLogEntry) => void;
  }) {
    return (
      <EventLogProvider onEvent={log}>
        <div data-testid="outside" />
        <Popover.Root onOpenChange={onOpenChange}>
          <Popover.Trigger
            data-testid="trigger"
            render={
              // Not draggable: a press released elsewhere is no link drag.
              <a href="#x" draggable={false} onClick={(event) => event.preventDefault()} />
            }
          >
            Filters
          </Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters" style={{ marginTop: 40 }}>
            content
          </Popover.Popup>
        </Popover.Root>
      </EventLogProvider>
    );
  }

  async function setup() {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fact = vi.fn<Handler>();
    const log = vi.fn<(e: EventLogEntry) => void>();
    render(<LinkTrigger onOpenChange={fact} log={log} />);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    log.mockClear();
    return { fact, log };
  }

  async function expectOneDismiss(
    fact: ReturnType<typeof vi.fn<Handler>>,
    log: ReturnType<typeof vi.fn>,
  ) {
    await settle(() => expect(fact).toHaveBeenCalledTimes(1));
    await quietPeriod(150, "a re-open by the click");
    expect(shown("popup")).toBe(false);
    expect(fact).toHaveBeenCalledTimes(1);
    const details = fact.mock.calls[0]![1] as { reason: string; event?: Event };
    expect(details.reason).toBe("dismiss");
    expect(details.event?.type).toBe("beforetoggle");
    expect(
      log.mock.calls.map(([e]) => [(e as EventLogEntry).kind, (e as EventLogEntry).value]),
    ).toEqual([["fact", false]]);
  }

  it("a click on the Trigger: one 'dismiss' fact with the beforetoggle, the popup stays closed, no request", async () => {
    const { fact, log } = await setup();
    await user.click(byId("trigger"));
    await expectOneDismiss(fact, log);
  });

  it("a press on the Trigger released outside: one 'dismiss' fact", async () => {
    const { fact, log } = await setup();
    const from = centre(byId("trigger"));
    const to = centre(byId("outside"));
    await act(async () => {
      await mouse.down(from.x, from.y);
      await mouse.move(to.x, to.y);
      await mouse.up(to.x, to.y);
    });
    await expectOneDismiss(fact, log);
  });

  it.runIf(browserName === "chromium")("a touch tap on the Trigger: as a click", async () => {
    const { fact, log } = await setup();
    const { x, y } = centre(byId("trigger"));
    await act(async () => {
      await touch.start(x, y);
      await touch.end();
    });
    await expectOneDismiss(fact, log);
  });
});
