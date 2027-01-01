// The order of the facts of one gesture (#295, overlay-open-state.md 3.9.2.1, 3.9.16.2.1), with
// real input in Chromium, Firefox and WebKit: a popover part tells its fact at its closing
// `beforetoggle`, synchronously inside the hide, so the popover parts one gesture closes report
// innermost first and before any dialog, in every engine, with no engine branch. Plus the end of
// the hide at the `toggle` (the CSS exit holds the content, a refused fact is shown again) and a
// non-button Trigger pressed while open (3.9.2.2). One shared log per row: the facts
// told, or an `EventLogProvider` for JS-free Roots. The grouped Escape (no user activation)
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
  leaveActEnvironment,
  onCleanup,
  quietPeriod,
  settle,
  sleep,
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
import { byKind } from "../../__tests__/by-kind.js";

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

/** The inner popover parts of the Dialog stack rows, each with its own fact spy. */
const insides: readonly (readonly [string, (onFact: Handler) => ReactNode])[] = [
  [
    "Popover",
    (onFact) => (
      <Popover.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup data-testid="inner" aria-label="Filters">
          filters
        </Popover.Popup>
      </Popover.Root>
    ),
  ],
  [
    "Menu",
    (onFact) => (
      <Menu.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Popup data-testid="inner">
          <Menu.Item>Rename</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
  ],
  [
    "Combobox",
    (onFact) => (
      <Combobox.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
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
    (onFact) => (
      <MultiSelect.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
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
      <Dialog.Root defaultOpen modal={modal} openChangeAction={byKind(undefined, onDialog)}>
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
          inside={<ControlledPopover onFact={handler("Popover")} />}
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
        <Popover.Root defaultOpen openChangeAction={byKind(undefined, handler("Popover"))}>
          <Popover.Trigger>Tools</Popover.Trigger>
          <Popover.Popup data-testid="outer" aria-label="Tools">
            <Menu.Root defaultOpen openChangeAction={byKind(undefined, handler("Menu"))}>
              <Menu.Trigger>Actions</Menu.Trigger>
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

function ControlledPopover({ onFact }: { onFact: Handler }) {
  const [open, setOpen] = useState(true);
  return (
    <Popover.Root
      open={open}
      openChangeAction={(next, details) => {
        setOpen(next);
        onFact(next, details);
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
    onFact,
    transition,
    refuse = false,
  }: {
    onFact?: Handler;
    transition?: boolean;
    refuse?: boolean;
  }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <input data-testid="field" aria-label="Field" />
        <Popover.Root
          open={open}

          openChangeAction={byKind(
            (next) => setOpen(next),
            (next, details) => {
              onFact?.(next, details);
              if (!refuse) setOpen(next);
            },
          )}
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
          onFact={() => atFact.push([byId("popup").matches(":popover-open"), content() !== null])}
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
    render(<Single refuse onFact={fact} />);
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
        <Popover.Root open={open} openChangeAction={fact}>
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
  it("an action told a dismissal that hides an Activity around the Popover: told once, and it opens again after the reveal", async () => {
    const fact = vi.fn<Handler>();
    let reveal: () => void = () => {};
    function Hiding() {
      const [visible, setVisible] = useState(true);
      reveal = () => setVisible(true);
      return (
        <Activity mode={visible ? "visible" : "hidden"}>
          <Popover.Root
            openChangeAction={byKind(undefined, (open, details) => {
              fact(open, details);
              if (!open) setVisible(false);
            })}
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
  // Activity hide's step out leaves the hide alone; the end-of-hide check armed at the
  // `beforetoggle` (#308, conventions 3.9.2.1) ends its wait while the Popover is hidden, so the
  // refused fact is shown again after the reveal, quietly. (The step-out guard is pinned by the
  // "reveals it in a microtask" rows below; this one can no longer reach it.)
  it("an action told a dismissal that hides an Activity around the Popover, a click outside, the fact refused: told once, shown again after the reveal (#304, #308)", async () => {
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

              openChangeAction={byKind(setOpen, (next, details) => {
                fact(next, details);
                if (!next) setVisible(false);
              })}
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
    const active = document.activeElement;
    // Awaited: a synchronous `act` leaves React's deferred render in its finished queue.
    await act(async () => reveal());
    // The wait for the hide ended while hidden; the parent's answer counts as given soon after the
    // reveal (3.9.4). The return moves no focus.
    await settle(() => expect(shown("popup")).toBe(true));
    expect(document.activeElement).toBe(active);
    await quietPeriod(100, "a second fact, a late hide");
    expect(shown("popup")).toBe(true);
    expect(document.activeElement).toBe(active);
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
      it(`an action told a dismissal that hides an Activity and reveals it in a microtask, ${gesture}${refused ? ", the fact refused" : ""}: no error, told once (#304)`, async () => {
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

                  openChangeAction={byKind(setOpen, (next, details) => {
                    fact(next, details);
                    if (next) return;
                    if (!refused) setOpen(false);
                    setVisible(false);
                    queueMicrotask(() => setVisible(true));
                  })}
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
          <Dialog.Root
            defaultOpen
            modal={modal}
            openChangeAction={byKind(undefined, handler("Dialog"))}
          >
            <Dialog.Trigger data-testid="dialog-trigger">Edit</Dialog.Trigger>
            <Dialog.Popup data-testid="dialog" aria-label="Edit" lightDismiss keepMounted>
              <Popover.Root defaultOpen openChangeAction={byKind(undefined, handler("Popover"))}>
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

  it("an action told a dismissal that moves focus out of the popup keeps it there (the platform restores none)", async () => {
    render(<Single onFact={(open) => !open && byId("field").focus()} />);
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
  function LinkTrigger({ onFact, log }: { onFact: Handler; log: (e: EventLogEntry) => void }) {
    return (
      <EventLogProvider onEvent={log}>
        <div data-testid="outside" />
        <Popover.Root openChangeAction={byKind(undefined, onFact)}>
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
    render(<LinkTrigger onFact={fact} log={log} />);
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

// Conventions 3.9.2.3 (#307): the telling runs inside the browser's hide, and so does
// the commit of the state it sets (a click outside runs those microtasks mid-hide in every engine;
// Escape too, except in Playwright's Firefox, whose key dispatch defers them, so the Escape
// variant pins nothing there). A `showPopover()` the library makes in that commit is blocked by
// HTML (`InvalidStateError`): it is made a task later instead, with no error. The mounted-open
// rows also run outside `act`, the production timing.
describe("a show blocked by a popover's hide is made a task later (#307)", () => {
  function trapErrors(): unknown[] {
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    onCleanup(() => window.removeEventListener("error", onError));
    return errors;
  }

  type Gesture = "a click outside" | "Escape" | "a click outside, outside act";
  const gestures: readonly Gesture[] = [
    "a click outside",
    "Escape",
    "a click outside, outside act",
  ];

  async function dismiss(gesture: Gesture, target = "outside"): Promise<void> {
    if (gesture === "Escape") {
      await user.keyboard("{Escape}");
      return;
    }
    const { x, y } = centre(byId(target));
    if (gesture === "a click outside") {
      await act(async () => {
        await mouse.click(x, y, "left");
      });
    } else {
      // Outside act: React flushes the fact's commit in the microtask checkpoint, inside the hide.
      const restore = leaveActEnvironment();
      try {
        await mouse.click(x, y, "left");
        await sleep(100);
      } finally {
        restore();
      }
    }
  }

  // R1, R2, R6: a popover part mounted open by the commit of a fact told inside a hide.
  const mountedOpen = [
    ["a Popover with defaultOpen", "uncontrolled"],
    ["a controlled Popover with open", "controlled"],
  ] as const;
  for (const [what, mode] of mountedOpen) {
    for (const gesture of gestures) {
      it(`a Popover's action, told a dismissal, mounts ${what}, ${gesture}: shown a task later, no error`, async () => {
        const errors = trapErrors();
        const fact = vi.fn<Handler>();
        function App() {
          const [confirm, setConfirm] = useState(false);
          const [confirmOpen, setConfirmOpen] = useState(false);
          const confirmProps =
            mode === "controlled"
              ? { open: confirmOpen, openChangeAction: setConfirmOpen }
              : { defaultOpen: true };
          return (
            <>
              <div data-testid="outside" />
              <Popover.Root
                openChangeAction={byKind(undefined, (open, details) => {
                  fact(open, details);
                  if (open) return;
                  setConfirm(true);
                  setConfirmOpen(true);
                })}
              >
                <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
                <Popover.Popup data-testid="popup" aria-label="Filters">
                  content
                </Popover.Popup>
              </Popover.Root>
              {confirm && (
                <Popover.Root {...confirmProps}>
                  <Popover.Trigger data-testid="confirm-trigger">Confirm</Popover.Trigger>
                  <Popover.Popup data-testid="confirm" aria-label="Confirm">
                    <button type="button">OK</button>
                  </Popover.Popup>
                </Popover.Root>
              )}
            </>
          );
        }
        render(<App />);
        await user.click(byId("trigger"));
        await settle(() => expect(shown("popup")).toBe(true));
        await dismiss(gesture);
        await settle(() => expect(shown("confirm")).toBe(true), 1000);
        await quietPeriod(100, "an error, a late hide");
        expect(errors).toEqual([]);
        expect(screen.queryByTestId("trigger")).not.toBeNull();
        expect(shown("popup")).toBe(false);
        expect(shown("confirm")).toBe(true);
        expect(fact).toHaveBeenCalledTimes(1);
        expect(fact.mock.calls[0]![0]).toBe(false);
        // The dismissed one opens again (its show hides the other, an auto popover).
        await user.click(byId("trigger"));
        await settle(() => expect(shown("popup")).toBe(true));
        expect(errors).toEqual([]);
      });
    }
  }

  it("a Popover's action, told a dismissal, mounts a Popover open and unmounts it in a microtask: nothing shown, no error", async () => {
    const errors = trapErrors();
    const show = vi.spyOn(HTMLElement.prototype, "showPopover");
    function App() {
      const [confirm, setConfirm] = useState(false);
      return (
        <>
          <div data-testid="outside" />
          <Popover.Root
            openChangeAction={byKind(undefined, (open) => {
              if (open) return;
              setConfirm(true);
              queueMicrotask(() => setConfirm(false));
            })}
          >
            <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="Filters">
              content
            </Popover.Popup>
          </Popover.Root>
          {confirm && (
            <Popover.Root defaultOpen>
              <Popover.Trigger>Confirm</Popover.Trigger>
              <Popover.Popup data-testid="confirm" aria-label="Confirm">
                confirm
              </Popover.Popup>
            </Popover.Root>
          )}
        </>
      );
    }
    render(<App />);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    show.mockClear();
    await dismiss("a click outside");
    await settle(() => expect(shown("popup")).toBe(false));
    await quietPeriod(150, "the retry of the unmounted Popup, an error");
    expect(errors).toEqual([]);
    expect(screen.queryByTestId("confirm")).toBeNull();
    // Only blocked calls (one per commit inside the hide): the retry found the Popup unmounted.
    const results = show.mock.results.map((result) => result.type);
    expect(results).toContain("throw");
    expect(results).not.toContain("return");
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
  });

  it("a Menu's action, told a dismissal, mounts a Popover open, a click outside: shown a task later, no error", async () => {
    const errors = trapErrors();
    const fact = vi.fn<Handler>();
    function App() {
      const [confirm, setConfirm] = useState(false);
      return (
        <>
          <div data-testid="outside" />
          <Menu.Root
            openChangeAction={byKind(undefined, (open, details) => {
              fact(open, details);
              if (!open) setConfirm(true);
            })}
          >
            <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
            <Menu.Popup data-testid="popup">
              <Menu.Item>Rename</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
          {confirm && (
            <Popover.Root defaultOpen>
              <Popover.Trigger>Confirm</Popover.Trigger>
              <Popover.Popup data-testid="confirm" aria-label="Confirm">
                <button type="button">OK</button>
              </Popover.Popup>
            </Popover.Root>
          )}
        </>
      );
    }
    render(<App />);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    await dismiss("a click outside");
    await settle(() => expect(shown("confirm")).toBe(true), 1000);
    await quietPeriod(100, "an error, a late hide");
    expect(errors).toEqual([]);
    expect(shown("popup")).toBe(false);
    expect(fact).toHaveBeenCalledTimes(1);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    expect(errors).toEqual([]);
  });

  // R4, R5: #307 as filed. A nested Popover's fact hides an `<Activity>` around its parent and
  // reveals it in a microtask: the parent's return is blocked by the child's hide, and comes a
  // task later, quietly (it is still returning: the blocked show did not end that for the layer
  // gate), and what waits on the parent (a Dialog inside) is shown only with it.
  for (const withDialog of [false, true]) {
    for (const child of ["uncontrolled", "adopted", "refused"] as const) {
      it(`#307: a nested Popover's fact hides an Activity around its parent and reveals it in a microtask, child ${child}${withDialog ? ", a non-modal Dialog open inside the parent" : ""}: no error, the parent returns quietly`, async () => {
        const errors = trapErrors();
        const childFacts = vi.fn<Handler>();
        const parentFacts = vi.fn<Handler>();
        const dialogFacts = vi.fn<Handler>();
        // Every `show()` of the Dialog, with whether the parent was shown then.
        const dialogShows: boolean[] = [];
        const dialogShow = HTMLDialogElement.prototype.show;
        vi.spyOn(HTMLDialogElement.prototype, "show").mockImplementation(function (
          this: HTMLDialogElement,
        ) {
          if (this.dataset.testid === "dialog") {
            dialogShows.push(screen.getByTestId("parent").matches(":popover-open"));
          }
          dialogShow.call(this);
        });
        function App() {
          const [childOpen, setChildOpen] = useState(false);
          const [visible, setVisible] = useState(true);
          const controlled = child === "uncontrolled" ? {} : { open: childOpen };
          return (
            <Activity mode={visible ? "visible" : "hidden"}>
              <Popover.Root openChangeAction={byKind(undefined, parentFacts)}>
                <Popover.Trigger data-testid="parent-trigger">Parent</Popover.Trigger>
                <Popover.Popup data-testid="parent" aria-label="Parent">
                  <button type="button" data-testid="first">
                    First
                  </button>
                  <div data-testid="pad" style={{ height: 60, width: 200 }}>
                    pad
                  </div>
                  <Popover.Root
                    {...controlled}
                    openChangeAction={byKind(setChildOpen, (next, details) => {
                      childFacts(next, details);
                      if (next) return;
                      if (child === "adopted") setChildOpen(false);
                      setVisible(false);
                      queueMicrotask(() => setVisible(true));
                    })}
                  >
                    <Popover.Trigger data-testid="child-trigger">Child</Popover.Trigger>
                    <Popover.Popup data-testid="child" aria-label="Child">
                      <button type="button">In child</button>
                    </Popover.Popup>
                  </Popover.Root>
                  {withDialog && (
                    <Dialog.Root
                      defaultOpen
                      modal={false}
                      openChangeAction={byKind(undefined, dialogFacts)}
                    >
                      <Dialog.Popup
                        data-testid="dialog"
                        aria-label="Note"
                        style={{ margin: "200px 0 0 300px" }}
                      >
                        <button type="button">In dialog</button>
                      </Dialog.Popup>
                    </Dialog.Root>
                  )}
                </Popover.Popup>
              </Popover.Root>
            </Activity>
          );
        }
        render(<App />);
        await user.click(byId("parent-trigger"));
        await settle(() => expect(shown("parent")).toBe(true));
        if (withDialog) await settle(() => expect(shown("dialog")).toBe(true));
        await user.click(byId("child-trigger"));
        await settle(() => expect(shown("child")).toBe(true));
        dialogShows.length = 0;
        // Where the press on the pad leaves focus: it is not moved by the parent's return.
        await dismiss("a click outside", "pad");
        await settle(() => expect(childFacts).toHaveBeenCalledTimes(1));
        await settle(() => expect(shown("parent")).toBe(true), 1000);
        if (withDialog) await settle(() => expect(shown("dialog")).toBe(true), 1000);
        if (child === "refused") await settle(() => expect(shown("child")).toBe(true), 1000);
        await quietPeriod(150, "an error, a second fact, a late show or hide");
        expect(errors).toEqual([]);
        expect(childFacts).toHaveBeenCalledTimes(1);
        expect(childFacts.mock.calls[0]![0]).toBe(false);
        expect(parentFacts).not.toHaveBeenCalled();
        expect(dialogFacts).not.toHaveBeenCalled();
        expect(shown("parent")).toBe(true);
        // A quiet return: the parent's initial focus target was not focused (the child's hide
        // returns focus to its Trigger, inside the parent; the child's re-open, refused, is quiet).
        expect(byId("first")).not.toHaveFocus();
        if (withDialog) {
          expect(shown("dialog")).toBe(true);
          // The Dialog came back with the parent, never while the parent was hidden.
          expect(dialogShows.length).toBeGreaterThan(0);
          expect(dialogShows.every((parentShown) => parentShown)).toBe(true);
        }
        if (child === "refused") {
          expect(shown("child")).toBe(true);
          return;
        }
        expect(shown("child")).toBe(false);
        await user.click(byId("child-trigger"));
        await settle(() => expect(shown("child")).toBe(true));
        expect(childFacts).toHaveBeenCalledTimes(1);
        expect(errors).toEqual([]);
      });
    }
  }
});

// Conventions 3.9.2.1 "A hide that ends without a `toggle`", 3.9.2.3 (#308). A dialog shown, or a
// popover around it hidden, inside a popover's closing `beforetoggle` hides that popover by a
// nested hide; the outer hide then returns with no `toggle`. Every closing `beforetoggle` arms a
// check that ends such a hide two timer tasks later, so the popover part opens again. A library
// Dialog does not show inside a library popover part's hide at all: it opens a task later and
// the hide ends with its own `toggle` and focus return. A click outside runs the handler mid-hide
// in every engine (Escape too, but in Playwright's Firefox, whose key dispatch defers it).
describe("a hide that gets no toggle still ends (#308)", () => {
  function trapErrors(): unknown[] {
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    onCleanup(() => window.removeEventListener("error", onError));
    return errors;
  }

  async function dismiss(gesture: "a click outside" | "Escape"): Promise<void> {
    if (gesture === "Escape") await user.keyboard("{Escape}");
    else await clickOutside();
  }

  /** Counts the `toggle` events of `element` with `newState` `closed`. */
  function closedToggles(element: HTMLElement): { count: number } {
    const counted = { count: 0 };
    const listener = (event: Event) => {
      if (event.target === element && (event as ToggleEvent).newState === "closed") counted.count++;
    };
    element.addEventListener("toggle", listener);
    onCleanup(() => element.removeEventListener("toggle", listener));
    return counted;
  }

  // R1 to R3: the consumer's own `<dialog>` from an action told a dismissal.
  const plainRows = [
    ["Popover", "showModal"],
    ["Popover", "show"],
    ["Menu", "showModal"],
  ] as const;
  for (const [kind, call] of plainRows) {
    it(`a ${kind}'s action, told a dismissal, calls a plain <dialog>'s ${call}(), a click outside: the ${kind} opens again`, async () => {
      const errors = trapErrors();
      const fact = vi.fn<Handler>();
      const onFact = (open: boolean, details: { readonly reason: string }) => {
        fact(open, details);
        if (open) return;
        const plain = byId("plain") as HTMLDialogElement;
        if (call === "showModal") plain.showModal();
        else plain.show();
      };
      render(
        <>
          <div data-testid="outside" />
          <dialog data-testid="plain">plain</dialog>
          {kind === "Popover" ? (
            <Popover.Root openChangeAction={byKind(undefined, onFact)}>
              <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="popup" aria-label="Filters">
                <button type="button">Inside</button>
              </Popover.Popup>
            </Popover.Root>
          ) : (
            <Menu.Root openChangeAction={byKind(undefined, onFact)}>
              <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
              <Menu.Popup data-testid="popup">
                <Menu.Item>Rename</Menu.Item>
              </Menu.Popup>
            </Menu.Root>
          )}
        </>,
      );
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      await dismiss("a click outside");
      await settle(() => expect((byId("plain") as HTMLDialogElement).open).toBe(true));
      expect(shown("popup")).toBe(false);
      await settle(() => expect(byId("trigger")).not.toHaveAttribute("data-open"));
      expect(byId("trigger")).not.toHaveAttribute("aria-expanded", "true");
      act(() => (byId("plain") as HTMLDialogElement).close());
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      expect(byId("trigger")).toHaveAttribute("data-open");
      expect(fact.mock.calls.filter(([open]) => !open)).toHaveLength(1);
      expect(errors).toEqual([]);
    });
  }

  // R4: a nested popover whose handler hides the popover around it.
  it("a nested Popover's action, told a dismissal, hides the parent's popup, a click outside: the child opens again with the parent", async () => {
    const errors = trapErrors();
    const child = vi.fn<Handler>();
    render(
      <>
        <div data-testid="outside" />
        <Popover.Root>
          <Popover.Trigger data-testid="parent-trigger">Parent</Popover.Trigger>
          <Popover.Popup data-testid="parent" aria-label="Parent">
            <Popover.Root
              openChangeAction={byKind(undefined, (open, details) => {
                child(open, details);
                if (!open) byId("parent").hidePopover();
              })}
            >
              <Popover.Trigger data-testid="trigger">Child</Popover.Trigger>
              <Popover.Popup data-testid="popup" aria-label="Child">
                child
              </Popover.Popup>
            </Popover.Root>
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await user.click(byId("parent-trigger"));
    await settle(() => expect(shown("parent")).toBe(true));
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    await dismiss("a click outside");
    await settle(() => expect(shown("parent")).toBe(false));
    expect(shown("popup")).toBe(false);
    await user.click(byId("parent-trigger"));
    await settle(() => expect(shown("parent")).toBe(true));
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    expect(child.mock.calls.filter(([open]) => !open)).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  // R5: a library Dialog mounted open from an action told a dismissal waits for the hide to end.
  for (const modal of [true, false]) {
    for (const gesture of ["a click outside", "Escape"] as const) {
      it(`a Popover's action, told a dismissal, mounts a ${modal ? "modal" : "non-modal"} Dialog open, ${gesture}: the hide ends with its toggle, the Dialog opens after it, the Popover opens again`, async () => {
        const errors = trapErrors();
        const fact = vi.fn<Handler>();
        function App() {
          const [confirm, setConfirm] = useState(false);
          return (
            <>
              <div data-testid="outside" />
              <Popover.Root
                openChangeAction={byKind(undefined, (open, details) => {
                  fact(open, details);
                  if (!open) setConfirm(true);
                })}
              >
                <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
                <Popover.Popup data-testid="popup" aria-label="Filters">
                  <button type="button">Inside</button>
                </Popover.Popup>
              </Popover.Root>
              {confirm && (
                <Dialog.Root defaultOpen modal={modal}>
                  <Dialog.Popup data-testid="dialog" aria-label="Confirm">
                    <Dialog.Close data-testid="dialog-close">OK</Dialog.Close>
                  </Dialog.Popup>
                </Dialog.Root>
              )}
            </>
          );
        }
        render(<App />);
        await user.click(byId("trigger"));
        await settle(() => expect(shown("popup")).toBe(true));
        const toggles = closedToggles(byId("popup"));
        await dismiss(gesture);
        await settle(() => expect(shown("dialog")).toBe(true), 1000);
        // The Popover's own hide ended with its `toggle` (not aborted by the Dialog's show).
        await settle(() => expect(toggles.count).toBe(1));
        expect(shown("popup")).toBe(false);
        await user.click(byId("dialog-close"));
        await settle(() => expect(shown("dialog")).toBe(false));
        // Escape: the Popover's focus return ran, and the Dialog returned focus there. A click
        // outside: the platform returns no focus for a light dismiss.
        if (gesture === "Escape") expect(byId("trigger")).toHaveFocus();
        else expect(document.activeElement).toBe(document.body);
        await user.click(byId("trigger"));
        await settle(() => expect(shown("popup")).toBe(true));
        expect(fact.mock.calls.filter(([open]) => !open)).toHaveLength(1);
        expect(errors).toEqual([]);
      });
    }
  }

  // R6: the same with the Popover refusing the dismissal.
  for (const modal of [true, false]) {
    it(`a controlled Popover refuses the dismissal and mounts a ${modal ? "modal" : "non-modal"} Dialog open, a click outside: no error, no loop, both shown`, async () => {
      const errors = trapErrors();
      const fact = vi.fn<Handler>();
      function App() {
        const [confirm, setConfirm] = useState(false);
        const [open, setOpen] = useState(false);
        return (
          <>
            <div data-testid="outside" />
            <Popover.Root
              open={open}

              openChangeAction={byKind(
                (next) => {
                  if (next) setOpen(true);
                },
                (next, details) => {
                  fact(next, details);
                  if (!next) setConfirm(true);
                },
              )}
            >
              <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="popup" aria-label="Filters">
                content
              </Popover.Popup>
            </Popover.Root>
            {confirm && (
              <Dialog.Root defaultOpen modal={modal}>
                <Dialog.Popup data-testid="dialog" aria-label="Confirm">
                  <Dialog.Close>OK</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Root>
            )}
          </>
        );
      }
      render(<App />);
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      await dismiss("a click outside");
      // The refused Popover is shown again when its hide ends, and the Dialog's held show runs
      // in a timer task: which comes first is not ordered. A Dialog shown after the Popover hides
      // it, with events in every engine (the library's hide before the show, conventions
      // 3.9.2.4, #311): refused again, and shown again.
      await settle(() => {
        expect(shown("dialog")).toBe(true);
        expect(shown("popup")).toBe(true);
      }, 2000);
      const facts = fact.mock.calls.length;
      await quietPeriod(200, "a loop of facts, shows and hides");
      expect(shown("dialog")).toBe(true);
      expect(shown("popup")).toBe(true);
      expect(fact.mock.calls.length).toBe(facts);
      // A second fact where the Dialog's show hid the shown-again Popover with events.
      expect(fact.mock.calls.filter(([next]) => !next).length).toBeLessThanOrEqual(2);
      expect(errors).toEqual([]);
    });
  }

  // R7: the Dialog the handler mounts is hidden by an `<Activity>` before its held show runs.
  it("a Popover's action, told a dismissal, mounts a Dialog open inside an Activity it hides in a microtask: not shown, no error", async () => {
    const errors = trapErrors();
    function App() {
      const [confirm, setConfirm] = useState(false);
      const [visible, setVisible] = useState(true);
      return (
        <>
          <div data-testid="outside" />
          <Popover.Root
            openChangeAction={byKind(undefined, (open) => {
              if (open) return;
              setConfirm(true);
              queueMicrotask(() => setVisible(false));
            })}
          >
            <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="Filters">
              content
            </Popover.Popup>
          </Popover.Root>
          <Activity mode={visible ? "visible" : "hidden"}>
            {confirm && (
              <Dialog.Root defaultOpen>
                <Dialog.Popup data-testid="dialog" aria-label="Confirm">
                  <Dialog.Close>OK</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Root>
            )}
          </Activity>
        </>
      );
    }
    render(<App />);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    await dismiss("a click outside");
    await settle(() => expect(shown("popup")).toBe(false));
    await settle(() => expect(byId("dialog")).not.toBeVisible());
    await quietPeriod(150, "the held show, an error");
    expect(shown("dialog")).toBe(false);
    expect(errors).toEqual([]);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
  });

  // R9: a JS-free Popover (no library open state) whose page calls `showModal()` in its own
  // closing `beforetoggle` listener.
  it("a JS-free Popover whose beforetoggle listener calls showModal(), a click outside: the Trigger's data-open goes, and it opens again", async () => {
    const errors = trapErrors();
    render(
      <>
        <div data-testid="outside" />
        <dialog data-testid="plain">plain</dialog>
        <Popover.Root>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            content
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    const popup = byId("popup");
    const listener = (event: Event) => {
      if ((event as ToggleEvent).newState === "closed") {
        (byId("plain") as HTMLDialogElement).showModal();
      }
    };
    popup.addEventListener("beforetoggle", listener);
    onCleanup(() => popup.removeEventListener("beforetoggle", listener));
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    await settle(() => expect(byId("trigger")).toHaveAttribute("data-open"));
    await dismiss("a click outside");
    await settle(() => expect((byId("plain") as HTMLDialogElement).open).toBe(true));
    expect(shown("popup")).toBe(false);
    await settle(() => expect(byId("trigger")).not.toHaveAttribute("data-open"));
    act(() => (byId("plain") as HTMLDialogElement).close());
    popup.removeEventListener("beforetoggle", listener);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    await settle(() => expect(byId("trigger")).toHaveAttribute("data-open"));
    expect(errors).toEqual([]);
  });
});
