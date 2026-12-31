// #251, #253, #256 (design/CHANGELOG.md, "one state's action holds one state"; the probe table of
// memo/architect/probes-251): requests the library makes that no consumer action is behind do not
// wait for a save pending elsewhere, and an urgent controlled value wins over a held request.
// Next to `not-held.browser.test.tsx` (#206), with real `showModal()` / `showPopover()`, a real
// pointer for the Combobox picks and a save: an awaited Button action, pending while the row
// acts and settled by the row (`settleSave`), so a slow machine cannot end it mid-row (#270).
//
// The rows run outside React's act environment: the deferred render, the held transition and the
// view transition land on their own schedule, which is what is measured. "At once" is asserted as
// "before the save settled" (the discriminator) and within a frame budget far below the save.
import { render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ReactNode } from "react";
import { userEvent } from "vitest/browser";
import { describe, expect, it, vi } from "vitest";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Menu } from "../menu/index.js";
import { Popover } from "../popover/index.js";
import { leaveActEnvironment, onCleanup, sleep, spyViewTransitions } from "./browser-helpers.js";

const SAVE_MS = 1500;
/** "At once": far below the save, with room for a slow CI frame. */
const AT_ONCE_MS = 300;

const $ = (testId: string) => screen.queryByTestId(testId);
const popoverOpen = (testId: string) => $(testId)?.matches(":popover-open") ?? false;
const dialogOpen = (testId: string) => ($(testId) as HTMLDialogElement | null)?.open ?? false;

/** Polls `check` once per frame; the time it first passed, or `null` after `timeout` ms. */
async function within(check: () => boolean, timeout: number): Promise<number | null> {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    if (check()) return performance.now() - start;
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  return null;
}

/** Whether `check` held on every frame for `ms`. */
async function holds(check: () => boolean, ms: number): Promise<boolean> {
  const start = performance.now();
  while (performance.now() - start < ms) {
    if (!check()) return false;
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  return true;
}

const savePending = () => $("save")?.hasAttribute("data-pending") ?? false;

/** Settles the running save's action (a no-op when none runs). */
let releaseSave: () => void = () => {};
/** Fails the running save's action. */
let failSave: () => void = () => {};

/**
 * Starts the unrelated save and waits until it shows pending. It stays pending until
 * `settleSave()` (or the test's teardown) settles it: a timed save ran out under load before the
 * row looked (#270).
 */
async function startSave(): Promise<void> {
  $("save")!.click();
  onCleanup(() => releaseSave());
  expect(await within(savePending, 500)).not.toBeNull();
}

/** Leaves nothing pending for the next row: React's entangled action lane is module-wide. */
async function settleSave(): Promise<void> {
  releaseSave();
  await within(() => !savePending(), 1000);
  await sleep(50);
}

/** The `types` of a `startViewTransition` call, or `null` for a callback-only call. */
function typesOf(arg: unknown): string[] | null {
  if (typeof arg !== "object" || arg === null || !("types" in arg)) return null;
  const types = (arg as { types?: Iterable<string> }).types;
  return types ? [...types] : null;
}

const COUNTRIES = ["Ada Lovelace", "Grace Hopper", "Alan Turing"];

function Picker({
  action,
  transition,
}: {
  action?: (next: string | null) => unknown;
  transition?: string;
}) {
  return (
    <Combobox.Root {...(action === undefined ? {} : { valueChangeAction: action })}>
      <Combobox.Input data-testid="input" aria-label="Author" />
      <Combobox.Popup data-testid="popup" transition={transition}>
        <Combobox.List>
          {({ query }) =>
            COUNTRIES.filter((name) => name.toLowerCase().includes(query.toLowerCase())).map(
              (name) => (
                <Combobox.Option key={name} value={name} data-testid={`opt-${name.split(" ")[0]}`}>
                  {name}
                </Combobox.Option>
              ),
            )
          }
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

function SaveButton() {
  return (
    <Button
      data-testid="save"
      action={() =>
        new Promise<void>((resolve, reject) => {
          releaseSave = resolve;
          failSave = () => reject(new Error("the save failed"));
        })
      }
    >
      Save
    </Button>
  );
}

/** Opens the listbox by typing and waits for it. */
async function openListbox(text: string): Promise<void> {
  await userEvent.click($("input")!);
  await userEvent.keyboard(text);
  expect(await within(() => popoverOpen("popup"), 1000)).not.toBeNull();
}

describe("#251: a Combobox pick with no valueChangeAction is not held", () => {
  it("no data-pending on the Input while a save is pending elsewhere", async () => {
    leaveActEnvironment();
    const view = render(
      <>
        <SaveButton />
        <Picker />
      </>,
    );
    await sleep(50);
    await openListbox("gr");
    // Started after the typing (slow in Firefox), without a pointer (no light dismiss).
    await startSave();
    await userEvent.click($("opt-Grace")!);
    expect(await within(() => !popoverOpen("popup"), AT_ONCE_MS)).not.toBeNull();
    expect(($("input") as HTMLInputElement).value).toBe("Grace Hopper");
    // Past the urgent write's own deferred render: nothing of the other save shows here.
    await sleep(50);
    const seen: string[] = [];
    const ok = await holds(() => {
      seen.push(`${savePending()}`);
      return !$("input")!.hasAttribute("data-pending");
    }, 400);
    expect(ok, `Input pending; save pending per frame: ${seen.join(",")}`).toBe(true);
    expect(savePending(), "the save is still pending").toBe(true);
    await settleSave();
    view.unmount();
  });
});

describe("#253: a pick closes the listbox in its own event", () => {
  it("with a 1.5 s valueChangeAction: closed at once, the Input pending for the action's duration", async () => {
    leaveActEnvironment();
    const view = render(<Picker action={() => sleep(SAVE_MS)} />);
    await sleep(50);
    await openListbox("gr");
    const picked = performance.now();
    await userEvent.click($("opt-Grace")!);
    expect(await within(() => !popoverOpen("popup"), AT_ONCE_MS)).not.toBeNull();
    expect($("input")).toHaveAttribute("data-pending");
    expect(await holds(() => $("input")!.hasAttribute("data-pending"), SAVE_MS - 600)).toBe(true);
    expect(await within(() => !$("input")!.hasAttribute("data-pending"), 1500)).not.toBeNull();
    expect(performance.now() - picked).toBeGreaterThan(SAVE_MS - 100);
    expect(popoverOpen("popup")).toBe(false);
    view.unmount();
  });

  it("with transition: exactly one view transition through the settle, at the close, with fsui-combobox-close and the instance type", async () => {
    leaveActEnvironment();
    const calls: { at: number; types: string[] | null }[] = [];
    const view = render(<Picker action={() => sleep(SAVE_MS)} transition="fade" />);
    await sleep(50);
    await openListbox("gr");
    await sleep(300);
    const start = performance.now();
    const spy = spyViewTransitions((arg) =>
      calls.push({ at: performance.now() - start, types: typesOf(arg) }),
    );
    await userEvent.click($("opt-Grace")!);
    expect(await within(() => !popoverOpen("popup"), AT_ONCE_MS + 300)).not.toBeNull();
    await sleep(200);
    // The close's commit, long before the value's action settles: one view transition, with the
    // close's types and this combobox's instance type.
    expect($("input")).toHaveAttribute("data-pending");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.at).toBeLessThan(AT_ONCE_MS + 300);
    const close = calls[0]!.types ?? [];
    expect(close).toContain("fsui-combobox-close");
    expect(close.filter((type) => type.startsWith("fsui-i-"))).toHaveLength(1);
    // The commit that ends the value's action carries the close's types again (React queues
    // them for every later transition while the action runs); the Popup's string is live only
    // in the commit that changed its open state, so it starts none (#251 rulings, 5.1).
    await within(() => !$("input")!.hasAttribute("data-pending"), SAVE_MS + 1000);
    await sleep(300);
    expect(calls).toHaveLength(1);
    spy.restore();
    view.unmount();
  });

  it("with transition: a pick, then a keystroke 400 ms later: two view transitions (close, open), none after the settle", async () => {
    leaveActEnvironment();
    const calls: (string[] | null)[] = [];
    const view = render(<Picker action={() => sleep(SAVE_MS)} transition="fade" />);
    await sleep(50);
    await openListbox("gr");
    await sleep(300);
    const spy = spyViewTransitions((arg) => calls.push(typesOf(arg)));
    await userEvent.click($("opt-Grace")!);
    expect(await within(() => !popoverOpen("popup"), AT_ONCE_MS + 300)).not.toBeNull();
    await sleep(400);
    await userEvent.keyboard("{Backspace}");
    expect(await within(() => popoverOpen("popup"), AT_ONCE_MS + 300)).not.toBeNull();
    await sleep(200);
    expect(calls).toHaveLength(2);
    expect(calls[1] ?? []).toContain("fsui-combobox-open");
    await within(() => !$("input")!.hasAttribute("data-pending"), SAVE_MS + 1000);
    await sleep(300);
    expect(calls).toHaveLength(2);
    spy.restore();
    view.unmount();
  });
});

// Review S1 of dev/251 (conventions 3.9.15 amended): the parent's own urgent values are intents.
// With a request held behind the app's own async transition, the parent opens and then closes the
// Dialog urgently; each step is applied at once with real `showModal()` / `close()`. The hold also
// pins the blind spot of conventions 2.3.1: the library cannot see an async transition of the app,
// so a dispatch made during one is a transition, and waits.
describe("#256: a held open, then the parent's urgent open={true} and open={false}", () => {
  let releaseApp: () => void = () => {};
  let appPending = false;

  function HeldScene() {
    const [open, setOpen] = useState(false);
    return (
      <div>
        <button
          type="button"
          data-testid="app-work"
          onClick={() =>
            startTransition(async () => {
              appPending = true;
              await new Promise<void>((resolve) => {
                releaseApp = resolve;
              });
              appPending = false;
            })
          }
        >
          Work
        </button>
        <Dialog.Root open={open} openChangeAction={setOpen} onOpenChange={setOpen}>
          <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="popup">
            <Dialog.Title>Edit</Dialog.Title>
            <button type="button" data-testid="app-close" onClick={() => setOpen(false)}>
              Done
            </button>
          </Dialog.Popup>
        </Dialog.Root>
        <button type="button" data-testid="app-open" onClick={() => setOpen(true)}>
          Open
        </button>
      </div>
    );
  }

  it("Dialog: shown at once at the urgent true, closed at once at the urgent false, while the app's own async transition is pending", async () => {
    leaveActEnvironment();
    const view = render(<HeldScene />);
    await sleep(50);
    onCleanup(() => releaseApp());
    $("app-work")!.click();
    // The Trigger's open request is a transition, held by the app's.
    $("trigger")!.click();
    expect(await holds(() => !dialogOpen("popup"), 200)).toBe(true);
    $("app-open")!.click();
    expect(await within(() => dialogOpen("popup"), AT_ONCE_MS)).not.toBeNull();
    $("app-close")!.click();
    expect(await within(() => !dialogOpen("popup"), AT_ONCE_MS)).not.toBeNull();
    expect(appPending).toBe(true);
    releaseApp();
    expect(await within(() => !appPending, 1000)).not.toBeNull();
    expect(await holds(() => !dialogOpen("popup"), 300)).toBe(true);
    view.unmount();
  });
});

type Kind = "Dialog" | "AlertDialog" | "Popover" | "Drawer";

/**
 * A controlled overlay the app opens itself (an urgent `setOpen(true)` from its own button), with
 * the handler alone or with both props, and a Close part whose `render` element may also call
 * `setOpen(false)` urgently.
 */
function OverlayScene({
  kind,
  withAction,
  urgentToo,
  onFact,
}: {
  kind: Kind;
  withAction: boolean;
  urgentToo: boolean;
  onFact: (next: boolean, reason: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const closeRender = urgentToo ? (
    <button type="button" onClick={() => setOpen(false)} />
  ) : undefined;
  const props = {
    open,
    ...(withAction ? { openChangeAction: setOpen } : {}),
    onOpenChange: (next: boolean, details: { reason: string }) => {
      onFact(next, details.reason);
      setOpen(next);
    },
  };
  let overlay: ReactNode;
  if (kind === "Dialog") {
    overlay = (
      <Dialog.Root {...props}>
        <Dialog.Popup data-testid="popup">
          <Dialog.Title>Edit</Dialog.Title>
          <Dialog.Close data-testid="close" render={closeRender}>
            Close
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    );
  } else if (kind === "AlertDialog") {
    overlay = (
      <AlertDialog.Root {...props}>
        <AlertDialog.Popup data-testid="popup">
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Description>Gone for good.</AlertDialog.Description>
          <AlertDialog.Cancel data-testid="close" render={closeRender}>
            Cancel
          </AlertDialog.Cancel>
          <AlertDialog.Action>Delete</AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    );
  } else if (kind === "Drawer") {
    overlay = (
      <Drawer.Root {...props}>
        <Drawer.Popup data-testid="popup">
          <Drawer.Title>Cart</Drawer.Title>
          <Drawer.Close data-testid="close" render={closeRender}>
            Close
          </Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    );
  } else {
    overlay = (
      <Popover.Root {...props}>
        <Popover.Popup data-testid="popup" side={null}>
          <Popover.Title>Shortcuts</Popover.Title>
          <Popover.Close data-testid="close" render={closeRender}>
            Close
          </Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    );
  }
  return (
    <div>
      <SaveButton />
      <button type="button" data-testid="opener" onClick={() => setOpen(true)}>
        Open
      </button>
      {overlay}
    </div>
  );
}

const kinds: readonly Kind[] = ["Dialog", "AlertDialog", "Popover", "Drawer"];

describe("#256: a controlled overlay's Close part while a save is pending elsewhere", () => {
  for (const kind of kinds) {
    const isOpen = () => (kind === "Popover" ? popoverOpen("popup") : dialogOpen("popup"));

    /** Renders, starts the save, opens through the app's urgent setState. */
    async function setup(withAction: boolean, urgentToo: boolean) {
      const facts: [boolean, string][] = [];
      const view = render(
        <OverlayScene
          kind={kind}
          withAction={withAction}
          urgentToo={urgentToo}
          onFact={(next, reason) => facts.push([next, reason])}
        />,
      );
      await sleep(50);
      await startSave();
      $("opener")!.click();
      // The app's urgent open: shown although the save is pending (#206).
      expect(await within(isOpen, AT_ONCE_MS + 300)).not.toBeNull();
      await sleep(50);
      return { facts, view };
    }

    it(`${kind}, open + onOpenChange (no openChangeAction): closed at once, told "activate" (R3)`, async () => {
      leaveActEnvironment();
      const errors = vi.spyOn(console, "error");
      const { facts, view } = await setup(false, false);
      $("close")!.click();
      expect(await within(() => !isOpen(), AT_ONCE_MS)).not.toBeNull();
      expect(savePending()).toBe(true);
      await sleep(50);
      expect(facts).toEqual([[false, "activate"]]);
      await settleSave();
      expect(isOpen()).toBe(false);
      // It opens again normally.
      $("opener")!.click();
      expect(await within(isOpen, AT_ONCE_MS + 300)).not.toBeNull();
      expect(
        errors.mock.calls.filter(([m]) => String(m).includes("`open` is set without")),
      ).toHaveLength(0);
      view.unmount();
    });

    // #329: the request is made in the event while the save is pending, so it is not held.
    for (const outcome of ["settles", "fails"] as const) {
      it(`${kind}, with openChangeAction={setOpen}: closed at once, and still closed after the save ${outcome}`, async () => {
        leaveActEnvironment();
        const reported = vi.spyOn(globalThis, "reportError").mockImplementation(() => {});
        const { facts, view } = await setup(true, false);
        $("close")!.click();
        expect(await within(() => !isOpen(), AT_ONCE_MS)).not.toBeNull();
        expect(savePending()).toBe(true);
        if (outcome === "fails") failSave();
        await settleSave();
        expect(savePending()).toBe(false);
        expect(reported).toHaveBeenCalledTimes(outcome === "fails" ? 1 : 0);
        expect(await holds(() => !isOpen(), 300)).toBe(true);
        // A request, not a fact.
        expect(facts).toEqual([]);
        view.unmount();
      });
    }

    it(`${kind}, with openChangeAction={setOpen} and an urgent setOpen(false) on the Close's render element: closed at once (R4)`, async () => {
      leaveActEnvironment();
      const { view } = await setup(true, true);
      $("close")!.click();
      expect(await within(() => !isOpen(), AT_ONCE_MS)).not.toBeNull();
      expect(savePending()).toBe(true);
      await settleSave();
      // The held request lands on a hidden popup: it stays closed.
      expect(await holds(() => !isOpen(), 300)).toBe(true);
      view.unmount();
    });
  }
});

// #329: only an unrelated action does not hold a close. The part's own awaited action still comes
// first: the popup stays open until it succeeds, and stays open when it fails. A menu is the
// exception: it closes at the choice, whatever the action does (menu.md 2.3).
describe("#329: a part's own action comes before its close, with openChangeAction={setOpen}", () => {
  type Part = "Dialog.Close" | "AlertDialog.Action" | "Menu.Item";
  let own: { resolve: () => void; reject: (error: Error) => void };

  function OwnActionScene({ part }: { part: Part }) {
    const [open, setOpen] = useState(false);
    const root = { open, openChangeAction: setOpen, onOpenChange: setOpen };
    const button = {
      "data-testid": "close",
      action: () =>
        new Promise<void>((resolve, reject) => {
          own = { resolve, reject };
        }),
    };
    return (
      <div>
        <SaveButton />
        <button type="button" data-testid="opener" onClick={() => setOpen(true)}>
          Open
        </button>
        {part === "Dialog.Close" && (
          <Dialog.Root {...root}>
            <Dialog.Popup data-testid="popup">
              <Dialog.Title>Edit</Dialog.Title>
              <Dialog.Close {...button}>Save and close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        )}
        {part === "AlertDialog.Action" && (
          <AlertDialog.Root {...root}>
            <AlertDialog.Popup data-testid="popup">
              <AlertDialog.Title>Delete?</AlertDialog.Title>
              <AlertDialog.Description>Gone for good.</AlertDialog.Description>
              <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
              <AlertDialog.Action {...button}>Delete</AlertDialog.Action>
            </AlertDialog.Popup>
          </AlertDialog.Root>
        )}
        {part === "Menu.Item" && (
          <Menu.Root {...root}>
            <Menu.Popup data-testid="popup" aria-label="Actions">
              <Menu.Item {...button}>Archive</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        )}
      </div>
    );
  }

  for (const part of ["Dialog.Close", "AlertDialog.Action", "Menu.Item"] as const) {
    const isOpen = () => (part === "Menu.Item" ? popoverOpen("popup") : dialogOpen("popup"));
    for (const elsewhere of ["nothing else pending", "a save pending elsewhere"] as const) {
      const saving = elsewhere === "a save pending elsewhere";
      for (const outcome of ["succeeds", "fails"] as const) {
        const name =
          part === "Menu.Item"
            ? `closed while its action runs, and still closed when it ${outcome}`
            : `open while its action runs, ${outcome === "succeeds" ? "closed" : "still open"} when it ${outcome}`;
        it(`${part}, ${elsewhere}: ${name}`, async () => {
          leaveActEnvironment();
          const reported = vi.spyOn(globalThis, "reportError").mockImplementation(() => {});
          const view = render(<OwnActionScene part={part} />);
          await sleep(50);
          if (saving) await startSave();
          $("opener")!.click();
          expect(await within(isOpen, AT_ONCE_MS + 300)).not.toBeNull();
          await sleep(50);
          $("close")!.click();
          onCleanup(() => own.resolve());
          if (part === "Menu.Item") {
            expect(await within(() => !isOpen(), AT_ONCE_MS)).not.toBeNull();
            expect(await holds(() => !isOpen(), 300)).toBe(true);
          } else {
            expect(await holds(isOpen, 400)).toBe(true);
          }
          expect($("close")).toHaveAttribute("data-pending", "");
          if (part === "Menu.Item") {
            if (outcome === "succeeds") own.resolve();
            else own.reject(new Error("the action failed"));
            expect(await holds(() => !isOpen(), 300)).toBe(true);
            expect(reported).toHaveBeenCalledTimes(outcome === "succeeds" ? 0 : 1);
          } else if (outcome === "succeeds") {
            own.resolve();
            expect(await within(() => !isOpen(), AT_ONCE_MS)).not.toBeNull();
          } else {
            own.reject(new Error("the action failed"));
            expect(await holds(isOpen, 300)).toBe(true);
            expect(reported).toHaveBeenCalledTimes(1);
          }
          expect(savePending()).toBe(saving);
          if (saving) await settleSave();
          expect(
            await holds(() => isOpen() === (outcome === "fails" && part !== "Menu.Item"), 200),
          ).toBe(true);
          view.unmount();
        });
      }
    }
  }
});

// #256: on a Root with `open` + `onOpenChange` alone, a part's close is a fact (the platform's
// hide, no apply effect), so focus return is the platform's and the fact path's. Pinned for a
// modal and a non-modal Dialog, a Popover and a Menu, opened from the app's own button.
type FocusKind = "modal Dialog" | "non-modal Dialog" | "Popover" | "Menu";

function FocusScene({ kind }: { kind: FocusKind }) {
  const [open, setOpen] = useState(false);
  const props = { open, onOpenChange: (next: boolean) => setOpen(next) };
  let overlay: ReactNode;
  if (kind === "Menu") {
    overlay = (
      <Menu.Root {...props}>
        <Menu.Popup data-testid="popup" aria-label="Actions">
          <Menu.Item data-testid="close">Rename</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    );
  } else if (kind === "Popover") {
    overlay = (
      <Popover.Root {...props}>
        <Popover.Popup data-testid="popup" side={null}>
          <Popover.Title>Shortcuts</Popover.Title>
          <Popover.Close data-testid="close">Close</Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    );
  } else {
    overlay = (
      <Dialog.Root {...props} modal={kind === "modal Dialog"}>
        <Dialog.Popup data-testid="popup">
          <Dialog.Title>Edit</Dialog.Title>
          <Dialog.Close data-testid="close">Close</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    );
  }
  return (
    <div>
      <button type="button" data-testid="opener" onClick={() => setOpen(true)}>
        Open
      </button>
      {overlay}
    </div>
  );
}

describe("#256: focus after a part's close that is a fact", () => {
  for (const kind of ["modal Dialog", "non-modal Dialog", "Popover", "Menu"] as const) {
    const isOpen = () =>
      kind === "Popover" || kind === "Menu" ? popoverOpen("popup") : dialogOpen("popup");
    it(`${kind}: focus returns to the app's opener`, async () => {
      leaveActEnvironment();
      const view = render(<FocusScene kind={kind} />);
      await sleep(50);
      await userEvent.click($("opener")!);
      expect(await within(isOpen, 1000)).not.toBeNull();
      await sleep(50);
      await userEvent.click($("close")!);
      expect(await within(() => !isOpen(), AT_ONCE_MS)).not.toBeNull();
      await sleep(50);
      expect(document.activeElement).toBe($("opener"));
      view.unmount();
    });
  }
});
