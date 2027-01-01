// #258: a container that hides keeps nothing shown inside it, and its next show brings back what
// is still open (layer-gate.ts, design/nested-popups.md 2, 7).
//
// 1. A `keepMounted` dialog container that closes with a nested popup open: `close()` hides no
//    popover (and closes no dialog), so before #258 the nested popup stayed in the top layer,
//    invisible inside the hidden content, and took the next Escape or outside click (a nested
//    modal dialog kept the page inert). The container's `<Activity>` has disconnected the nested
//    Popup's effects by the time the container hides, so the container steps them out.
// 2. A container reopened while its content is still held for a CSS exit animation, the nested
//    Popup not re-rendering in that commit: its apply effect does not run, so before #258 the
//    container's show hid it ("hide all popovers until") and it was reported as a dismissal.
import { act, render, screen } from "@testing-library/react";
import type { ReactNode, ViewTransitionClass } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { addStyle, flushFor, onCleanup, settle } from "../../__tests__/browser-helpers.js";
import { browserName } from "../../__tests__/engine.js";
import { AlertDialog } from "../../alert-dialog/index.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { Menu } from "../../menu/index.js";
import { Popover } from "../../popover/index.js";
import type { WhenHidden } from "./layer-gate.js";
import { byKind } from "../../__tests__/by-kind.js";

type OpenChange = (open: boolean, details: { reason: string }) => void;

const noop = () => {};
const outer = () => screen.getByTestId("outer-popup") as HTMLDialogElement;
const innerPopup = () => screen.getByTestId("inner-popup");
const innerTrigger = () => screen.getByTestId("inner-trigger");

/** Counts the `toggle` events of the nested popup (a document capture listener). */
function watchInnerToggles(): { readonly count: () => number } {
  let count = 0;
  const listener = (event: Event) => {
    if (
      event.target instanceof Element &&
      event.target.getAttribute("data-testid") === "inner-popup"
    ) {
      count += 1;
    }
  };
  document.addEventListener("toggle", listener, true);
  onCleanup(() => document.removeEventListener("toggle", listener, true));
  return { count: () => count };
}

/** The point at the centre of `element` hits it: nothing shown later covers it. */
function onTop(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  if (rect.width === 0) return false;
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return element.contains(hit);
}

interface InnerCase {
  readonly name: string;
  readonly render: (onFact: OpenChange) => ReactNode;
  /** `"closes"`: a menu closes, reported as a dismissal, instead of stepping out (#263). */
  readonly whenHidden?: WhenHidden;
}

const INNER: readonly InnerCase[] = [
  {
    name: "Popover",
    render: (onFact) => (
      <Popover.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
        <Popover.Trigger data-testid="inner-trigger">Filters</Popover.Trigger>
        <Popover.Popup data-testid="inner-popup">
          <Popover.Title>Filters</Popover.Title>
          <button type="button">Apply</button>
        </Popover.Popup>
      </Popover.Root>
    ),
  },
  {
    name: "Combobox",
    whenHidden: "closes",
    render: (onFact) => (
      <Combobox.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
        <Combobox.Label>Command</Combobox.Label>
        <Combobox.Input data-testid="inner-trigger" />
        <Combobox.Popup data-testid="inner-popup">
          <Combobox.List>
            <Combobox.Option value="copy">Copy</Combobox.Option>
            <Combobox.Option value="paste">Paste</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    name: "Menu",
    whenHidden: "closes",
    render: (onFact) => (
      <Menu.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
        <Menu.Trigger data-testid="inner-trigger">Actions</Menu.Trigger>
        <Menu.Popup data-testid="inner-popup">
          <Menu.Item>Rename</Menu.Item>
          <Menu.Item>Delete</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
];

interface ContainerProps {
  readonly open: boolean;
  readonly keepMounted: boolean;
  readonly transition?: ViewTransitionClass | undefined;
  readonly children: ReactNode;
}

interface ContainerCase {
  readonly name: string;
  readonly render: (props: ContainerProps) => ReactNode;
}

const CONTAINERS: readonly ContainerCase[] = [
  {
    name: "modal Dialog",
    render: ({ open, keepMounted, transition, children }) => (
      <Dialog.Root open={open} openChangeAction={noop}>
        <Dialog.Popup data-testid="outer-popup" keepMounted={keepMounted} transition={transition}>
          <Dialog.Title>Palette</Dialog.Title>
          {children}
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "AlertDialog",
    render: ({ open, keepMounted, transition, children }) => (
      <AlertDialog.Root open={open} openChangeAction={noop}>
        <AlertDialog.Popup
          data-testid="outer-popup"
          keepMounted={keepMounted}
          transition={transition}
        >
          <AlertDialog.Title>Confirm</AlertDialog.Title>
          {children}
          <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    name: "Drawer",
    render: ({ open, keepMounted, transition, children }) => (
      <Drawer.Root open={open} openChangeAction={noop}>
        <Drawer.Popup data-testid="outer-popup" keepMounted={keepMounted} transition={transition}>
          <Drawer.Title>Filters</Drawer.Title>
          {children}
        </Drawer.Popup>
      </Drawer.Root>
    ),
  },
  {
    name: "non-modal Dialog",
    render: ({ open, keepMounted, transition, children }) => (
      <Dialog.Root open={open} modal={false} openChangeAction={noop}>
        <Dialog.Popup data-testid="outer-popup" keepMounted={keepMounted} transition={transition}>
          <Dialog.Title>Palette</Dialog.Title>
          {children}
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
];

/**
 * Renders the container controlled, with `inner` created once: a re-render of the container
 * does not re-render it (the element is the same), as for memoised content.
 */
function setup(
  container: ContainerCase,
  inner: ReactNode,
  rest: Omit<ContainerProps, "open" | "children">,
) {
  const Harness = ({ open }: { open: boolean }) =>
    container.render({ open, ...rest, children: inner });
  const { rerender } = render(<Harness open />);
  return { setOpen: (open: boolean) => rerender(<Harness open={open} />) };
}

for (const container of CONTAINERS) {
  for (const transition of [undefined, "none"] as const) {
    const variant = transition === undefined ? "" : `, transition="${transition}"`;
    describe(`a keepMounted ${container.name}${variant} closed with a nested popup open (#258)`, () => {
      for (const innerCase of INNER) {
        if (innerCase.whenHidden === "closes") {
          it(`${innerCase.name}: closes with the container, one dismissal, closed at the reopen (#263)`, async () => {
            const onFact = vi.fn<OpenChange>();
            const { setOpen } = setup(container, innerCase.render(onFact), {
              keepMounted: true,
              transition,
            });
            await settle(() => {
              expect(outer().open).toBe(true);
              expect(innerPopup().matches(":popover-open")).toBe(true);
            });
            setOpen(false);
            await settle(() => expect(outer().open).toBe(false));
            expect(innerPopup().matches(":popover-open")).toBe(false);
            await settle(() => expect(onFact).toHaveBeenCalledTimes(1));
            expect(onFact).toHaveBeenCalledWith(
              false,
              expect.objectContaining({ reason: "dismiss" }),
            );
            expect(innerTrigger()).not.toHaveAttribute("data-open");
            setOpen(true);
            await settle(() => expect(outer().open).toBe(true));
            await flushFor(0);
            expect(onFact).toHaveBeenCalledTimes(1);
            expect(innerPopup().matches(":popover-open")).toBe(false);
            expect(innerTrigger()).not.toHaveAttribute("data-open");
          });
          continue;
        }
        it(`${innerCase.name}: steps out with the container, open in state, and comes back on reopen`, async () => {
          const onFact = vi.fn<OpenChange>();
          const toggles = watchInnerToggles();
          const { setOpen } = setup(container, innerCase.render(onFact), {
            keepMounted: true,
            transition,
          });
          await settle(() => {
            expect(outer().open).toBe(true);
            expect(innerPopup().matches(":popover-open")).toBe(true);
          });
          setOpen(false);
          await settle(() => expect(outer().open).toBe(false));
          // Out of the top layer with its container; its state is still open.
          expect(innerPopup().matches(":popover-open")).toBe(false);
          expect(innerTrigger()).toHaveAttribute("data-open");
          // An Escape now reaches no invisible popup (before #258 it hid the nested one).
          await flushFor(0);
          const before = toggles.count();
          await userEvent.keyboard("{Escape}");
          await flushFor(0);
          expect(toggles.count()).toBe(before);
          setOpen(true);
          await settle(() => {
            expect(outer().open).toBe(true);
            expect(innerPopup().matches(":popover-open")).toBe(true);
          });
          await flushFor(0);
          expect(onFact).not.toHaveBeenCalled();
          expect(innerPopup().matches(":popover-open")).toBe(true);
          expect(innerTrigger()).toHaveAttribute("data-open");
          expect(onTop(innerPopup())).toBe(true);
        });
      }
    });
  }

  it(`a keepMounted ${container.name} closed with a nested modal Dialog open: the page is not left inert (#258)`, async () => {
    const onFact = vi.fn<OpenChange>();
    const inner = (
      <Dialog.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
        <Dialog.Trigger data-testid="inner-trigger">Details</Dialog.Trigger>
        <Dialog.Popup data-testid="inner-popup">
          <Dialog.Title>Details</Dialog.Title>
          <button type="button">OK</button>
        </Dialog.Popup>
      </Dialog.Root>
    );
    const { setOpen } = setup(container, inner, { keepMounted: true });
    const innerDialog = () => innerPopup() as HTMLDialogElement;
    await settle(() => {
      expect(outer().open).toBe(true);
      expect(innerDialog().matches(":modal")).toBe(true);
    });
    setOpen(false);
    await settle(() => expect(outer().open).toBe(false));
    expect(innerDialog().open).toBe(false);
    expect(document.querySelector(":modal")).toBeNull();
    expect(innerTrigger()).toHaveAttribute("data-open");
    setOpen(true);
    await settle(() => {
      expect(outer().open).toBe(true);
      expect(innerDialog().matches(":modal")).toBe(true);
    });
    await flushFor(0);
    expect(onFact).not.toHaveBeenCalled();
    // Shown after its container, so above it.
    expect(onTop(innerDialog())).toBe(true);
  });
}

/** A 400 ms CSS exit on the outer dialog, so its content is held while it fades. */
const EXIT_CSS = `
dialog[data-testid="outer-popup"] {
  opacity: 0;
  transition: opacity 400ms, display 400ms allow-discrete, overlay 400ms allow-discrete;
}
dialog[data-testid="outer-popup"][open] { opacity: 1; }
@starting-style { dialog[data-testid="outer-popup"][open] { opacity: 0; } }
`;

interface ExitInnerCase {
  readonly name: string;
  readonly render: (onFact: OpenChange) => ReactNode;
  readonly shown: () => boolean;
}

const EXIT_INNER: readonly ExitInnerCase[] = [
  { ...INNER[0]!, shown: () => innerPopup().matches(":popover-open") },
  {
    // A dialog's `close` event changes no state of its Popup: nothing re-renders it before the
    // container's show, so only the container's `rejoin` brings it back.
    name: "modal Dialog",
    render: (onFact) => (
      <Dialog.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
        <Dialog.Trigger data-testid="inner-trigger">Details</Dialog.Trigger>
        <Dialog.Popup data-testid="inner-popup">
          <Dialog.Title>Details</Dialog.Title>
          <button type="button">OK</button>
        </Dialog.Popup>
      </Dialog.Root>
    ),
    shown: () => innerPopup().matches(":modal"),
  },
];

describe("a container reopened during its exit animation, the nested popup not re-rendering (#258)", () => {
  for (const container of [CONTAINERS[0]!, CONTAINERS[3]!]) {
    for (const keepMounted of [false, true]) {
      for (const innerCase of EXIT_INNER) {
        it(`${container.name}${keepMounted ? " (keepMounted)" : ""} > ${innerCase.name}: shown again, no dismissal`, async () => {
          addStyle(EXIT_CSS);
          const onFact = vi.fn<OpenChange>();
          let renders = 0;
          function Inner() {
            renders += 1;
            return innerCase.render(onFact);
          }
          const { setOpen } = setup(container, <Inner />, { keepMounted });
          await settle(() => {
            expect(outer().open).toBe(true);
            expect(innerCase.shown()).toBe(true);
          });
          setOpen(false);
          await settle(() => expect(outer().open).toBe(false));
          // Still fading: the content is held (neither hidden by the <Activity> nor unmounted).
          const trigger = screen.queryByTestId("inner-trigger");
          const held =
            outer().getAnimations().length > 0 &&
            trigger !== null &&
            trigger.closest('[style*="display: none"]') === null;
          // Measured: only Chromium holds the content here (the case under test). Firefox and
          // WebKit run no exit for this dialog (the content is released at the close), and the
          // reopen is the ordinary one: the same outcome is asserted.
          if (browserName === "chromium") expect(held).toBe(true);
          const rendersBefore = renders;
          await act(async () => setOpen(true));
          if (held) expect(renders).toBe(rendersBefore);
          await settle(() => {
            expect(outer().open).toBe(true);
            expect(innerCase.shown()).toBe(true);
          });
          await flushFor(0);
          expect(onFact).not.toHaveBeenCalled();
          expect(innerCase.shown()).toBe(true);
          expect(innerTrigger()).toHaveAttribute("data-open");
          expect(onTop(innerPopup())).toBe(true);
        });
      }
    }
  }
});
describe("a dismissal after a close/reopen cycle is reported (#258 review, B1)", () => {
  // The step out's own close event may come when no listener hears it (the container's close
  // releases its hold and the <Activity> detaches the nested ref first): nothing it leaves behind
  // may swallow the user's next dismissal of the nested popup.
  for (const container of [CONTAINERS[0]!, CONTAINERS[3]!]) {
    for (const exit of [false, true]) {
      for (const innerCase of EXIT_INNER) {
        it(`${container.name}${exit ? " (CSS exit)" : ""} > ${innerCase.name}: Escape after the reopen is told`, async () => {
          if (exit) addStyle(EXIT_CSS);
          const onFact = vi.fn<OpenChange>();
          const { setOpen } = setup(container, innerCase.render(onFact), {
            keepMounted: true,
          });
          await settle(() => {
            expect(outer().open).toBe(true);
            expect(innerCase.shown()).toBe(true);
          });
          setOpen(false);
          await settle(() => expect(outer().open).toBe(false));
          // Past any exit animation and every queued close / toggle task.
          await flushFor(500);
          setOpen(true);
          await settle(() => {
            expect(outer().open).toBe(true);
            expect(innerCase.shown()).toBe(true);
          });
          await flushFor(0);
          expect(onFact).not.toHaveBeenCalled();
          await userEvent.keyboard("{Escape}");
          await settle(() => expect(onFact).toHaveBeenCalledTimes(1));
          expect(onFact).toHaveBeenCalledWith(
            false,
            expect.objectContaining({ reason: "dismiss" }),
          );
          expect(innerCase.shown()).toBe(false);
          expect(innerTrigger()).not.toHaveAttribute("data-open");
          expect(outer().open).toBe(true);
        });
      }
    }
  }
});

describe("focus when a dialog container closes over a nested modal Dialog (#258 review, S1)", () => {
  for (const container of CONTAINERS) {
    for (const keepMounted of [false, true]) {
      it(`${container.name}${keepMounted ? " (keepMounted)" : ""}: focus returns to the container's opener`, async () => {
        const inner = (
          <Dialog.Root defaultOpen openChangeAction={byKind(undefined, noop)}>
            <Dialog.Trigger data-testid="inner-trigger">Details</Dialog.Trigger>
            <Dialog.Popup data-testid="inner-popup">
              <Dialog.Title>Details</Dialog.Title>
              <button type="button">OK</button>
            </Dialog.Popup>
          </Dialog.Root>
        );
        const Harness = ({ open }: { open: boolean }) => (
          <>
            <button type="button" data-testid="opener">
              Open
            </button>
            {container.render({ open, keepMounted, children: inner })}
          </>
        );
        const { rerender } = render(<Harness open={false} />);
        // The opener holds focus when the container opens (what a Trigger click leaves).
        screen.getByTestId("opener").focus();
        rerender(<Harness open />);
        await settle(() => {
          expect(outer().open).toBe(true);
          expect((innerPopup() as HTMLDialogElement).open).toBe(true);
        });
        expect(innerPopup().contains(document.activeElement)).toBe(true);
        rerender(<Harness open={false} />);
        await settle(() => expect(outer().open).toBe(false));
        await flushFor(0);
        expect(document.activeElement).toBe(screen.getByTestId("opener"));
      });
    }
  }
});
describe("two nested Dialogs in a closing Dialog (#258 re-review, RB1)", () => {
  // Step outs go deepest first, so the inner dialog's `close` event comes before the middle
  // one's, and passes the middle dialog on its capture path: only each dialog's own event may
  // be taken for its step out.
  for (const keepMounted of [false, true]) {
    for (const middleModal of [true, false]) {
      it(`${keepMounted ? "keepMounted" : "unmounting"} container, ${middleModal ? "modal" : "non-modal"} middle Dialog: neither nested dialog is reported`, async () => {
        const onMiddle = vi.fn<OpenChange>();
        const onInner = vi.fn<OpenChange>();
        const nested = (
          <Dialog.Root
            defaultOpen
            modal={middleModal}
            openChangeAction={byKind(undefined, onMiddle)}
          >
            <Dialog.Trigger data-testid="middle-trigger">Middle</Dialog.Trigger>
            <Dialog.Popup data-testid="middle-popup">
              <Dialog.Title>Middle</Dialog.Title>
              <Dialog.Root defaultOpen openChangeAction={byKind(undefined, onInner)}>
                <Dialog.Trigger data-testid="inner-trigger">Inner</Dialog.Trigger>
                <Dialog.Popup data-testid="inner-popup">
                  <Dialog.Title>Inner</Dialog.Title>
                  <button type="button">OK</button>
                </Dialog.Popup>
              </Dialog.Root>
            </Dialog.Popup>
          </Dialog.Root>
        );
        const middle = () => screen.getByTestId("middle-popup") as HTMLDialogElement;
        const inner = () => innerPopup() as HTMLDialogElement;
        const { setOpen } = setup(CONTAINERS[0]!, nested, { keepMounted });
        await settle(() => {
          expect(outer().open).toBe(true);
          expect(middle().open).toBe(true);
          expect(inner().open).toBe(true);
        });
        setOpen(false);
        await settle(() => expect(outer().open).toBe(false));
        // Every queued close event has run.
        await flushFor(100);
        expect(onMiddle).not.toHaveBeenCalled();
        expect(onInner).not.toHaveBeenCalled();
        expect(document.querySelector(":modal")).toBeNull();
        if (!keepMounted) return;
        expect(middle().open).toBe(false);
        expect(inner().open).toBe(false);
        expect(screen.getByTestId("middle-trigger")).toHaveAttribute("data-open");
        setOpen(true);
        await settle(() => {
          expect(outer().open).toBe(true);
          expect(middle().open).toBe(true);
          expect(inner().open).toBe(true);
        });
        await flushFor(0);
        expect(onMiddle).not.toHaveBeenCalled();
        expect(onInner).not.toHaveBeenCalled();
        expect(onTop(inner())).toBe(true);
        // And a later dismissal is reported. One Escape closes the inner dialog; WebKit (CI) closes
        // the middle modal one with it (both were shown by script with no user activation
        // between, so their close watchers form one group, as HTML allows). Either way each
        // dialog the platform closed is reported once, and one still open is not.
        await userEvent.keyboard("{Escape}");
        await settle(() => expect(onInner).toHaveBeenCalledTimes(1));
        await flushFor(0);
        // Closed, or unmounted with the middle dialog's content when that closed too.
        const innerAfter = screen.queryByTestId("inner-popup") as HTMLDialogElement | null;
        expect(innerAfter?.open ?? false).toBe(false);
        expect(onMiddle).toHaveBeenCalledTimes(middle().open ? 0 : 1);
        if (!middle().open) {
          expect(onMiddle).toHaveBeenCalledWith(
            false,
            expect.objectContaining({ reason: "dismiss" }),
          );
        }
      });
    }
  }
});
