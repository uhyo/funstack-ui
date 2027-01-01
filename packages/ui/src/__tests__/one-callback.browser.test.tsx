// #329 step 4 (conventions 3.9.1, 3.9.4): a controlled overlay and its one callback, with the
// platform's own Escape and light dismiss. The rows of every overlay are in
// overlay-one-callback-suite.tsx (jsdom); these assert what the user sees: when the popup is in the
// top layer, frame by frame, and where focus is. Outside React's act environment.
import { render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { userEvent } from "vitest/browser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Menu } from "../menu/index.js";
import { Popover } from "../popover/index.js";
import { leaveActEnvironment, onCleanup, quietPeriod } from "./browser-helpers.js";
import { mouse } from "./browser-commands.js";
import { errorProbe, ErrorWatch, expectReported } from "./helpers.js";

type Change = (open: boolean, details: { readonly reason: string }) => unknown;
interface SceneProps {
  readonly root: {
    readonly open: boolean;
    readonly openChangeAction: Change;
  };
}

/** Shown by any means: `dialog.open`, or `:popover-open`. */
const popup = () => screen.queryByTestId("popup");
const isOpen = () => popup()?.matches(":popover-open, dialog[open]") ?? false;
const trigger = () => screen.getByTestId("trigger");

const scenes: Record<string, { ui: ComponentType<SceneProps>; press: () => Promise<void> }> = {
  Popover: {
    ui: ({ root }) => (
      <Popover.Root {...root}>
        <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
        <Popover.Popup data-testid="popup" aria-label="Filters">
          <input aria-label="Name" />
        </Popover.Popup>
      </Popover.Root>
    ),
    press: pressOutside,
  },
  Menu: {
    ui: ({ root }) => (
      <Menu.Root {...root}>
        <Menu.Trigger data-testid="trigger">Open</Menu.Trigger>
        <Menu.Popup data-testid="popup">
          <Menu.Item>Archive</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
    press: pressOutside,
  },
  Dialog: {
    ui: ({ root }) => (
      <Dialog.Root {...root}>
        <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" aria-label="Edit" lightDismiss>
          <input aria-label="Name" />
        </Dialog.Popup>
      </Dialog.Root>
    ),
    press: pressOutside,
  },
  Drawer: {
    ui: ({ root }) => (
      <Drawer.Root {...root}>
        <Drawer.Trigger data-testid="trigger">Open</Drawer.Trigger>
        <Drawer.Popup data-testid="popup" aria-label="Edit" side="left">
          <Drawer.Close>Close</Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    ),
    press: pressOutside,
  },
};

/** A press in the page's far corner: on the backdrop of a modal dialog. */
async function pressOutside(): Promise<void> {
  const target = document.documentElement;
  await mouse.pressOn(target, { at: { x: window.innerWidth - 4, y: window.innerHeight - 4 } });
}

function Page({
  scene: Scene,
  change,
}: {
  readonly scene: ComponentType<SceneProps>;
  readonly change: (setOpen: (open: boolean) => void) => Change;
}): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ minHeight: "90vh" }}>
      <Scene root={{ open, openChangeAction: change(setOpen) }} />
    </div>
  );
}

/** Records on every frame, until the returned function is called, whether the popup was shown. */
function watchFrames(): () => boolean[] {
  const frames: boolean[] = [];
  let running = true;
  const tick = () => {
    if (!running) return;
    frames.push(isOpen());
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const stop = () => {
    running = false;
    return frames;
  };
  onCleanup(() => void stop());
  return stop;
}

beforeEach(() => {
  leaveActEnvironment();
});

describe("one callback (#329)", () => {
  for (const [name, { ui, press }] of Object.entries(scenes)) {
    it(`${name}, openChangeAction={setOpen}: the Trigger, Escape and a press outside, each told once`, async () => {
      const heard = vi.fn<Change>();
      render(
        <Page
          scene={ui}
          change={(setOpen) => (open, details) => {
            heard(open, details);
            setOpen(open);
          }}
        />,
      );
      for (const close of [() => userEvent.keyboard("{Escape}"), press]) {
        await userEvent.click(trigger());
        await expect.poll(isOpen).toBe(true);
        const stop = watchFrames();
        await close();
        await expect.poll(isOpen).toBe(false);
        await quietPeriod(100, "the popup must not come back");
        // Shown, then hidden for good.
        expect(
          stop()
            .join()
            .replace(/^(true,?)*(false,?)*$/, ""),
        ).toBe("");
        expect(trigger()).not.toHaveAttribute("data-open");
        expect(document.querySelector("[data-pending]")).toBeNull();
      }
      expect(heard.mock.calls.map(([open, { reason }]) => [open, reason])).toEqual([
        [true, "activate"],
        [false, "dismiss"],
        [true, "activate"],
        [false, "dismiss"],
      ]);
    });

    it(`${name}, async (open) => { await save(); setOpen(open) }: Escape closes for good, before the save ends`, async () => {
      let saved = () => {};
      render(
        <Page
          scene={ui}
          change={(setOpen) => async (open) => {
            if (!open) await new Promise<void>((resolve) => (saved = resolve));
            startTransition(() => setOpen(open));
          }}
        />,
      );
      await userEvent.click(trigger());
      await expect.poll(isOpen).toBe(true);
      const stop = watchFrames();
      await userEvent.keyboard("{Escape}");
      await expect.poll(isOpen).toBe(false);
      await quietPeriod(150, "the popup must not come back while the save runs");
      saved();
      await quietPeriod(150, "nor when it has ended");
      expect(
        stop()
          .join()
          .replace(/^(true,?)*(false,?)*$/, ""),
      ).toBe("");
      expect(trigger()).toHaveFocus();
    });
  }

  // React hands out ten transition lanes in turn and renders the lowest first, so a later update
  // may commit earlier. A round takes a fixed but unknown number of lanes; with 0 to 3 more per
  // round, one of the four blocks of ten rounds puts the answer on every lane in turn.
  it("Popover: many dismissals in a row, each answered in a transition: never shown again", async () => {
    let answer = () => {};
    let takeLane = () => {};
    function Lanes() {
      const [count, setCount] = useState(0);
      takeLane = () => startTransition(() => setCount((latest) => latest + 1));
      return <output data-testid="lanes">{count}</output>;
    }
    render(
      <>
        <Lanes />
        <Page
          scene={scenes["Popover"]!.ui}
          change={(setOpen) => async (open) => {
            if (!open) await new Promise<void>((resolve) => (answer = resolve));
            startTransition(() => setOpen(open));
          }}
        />
      </>,
    );
    const show = vi.spyOn(HTMLElement.prototype, "showPopover");
    onCleanup(() => show.mockRestore());
    for (let round = 1; round <= 40; round++) {
      await userEvent.click(trigger());
      await expect.poll(isOpen).toBe(true);
      await userEvent.keyboard("{Escape}");
      await expect.poll(isOpen).toBe(false);
      await quietPeriod(10, "the hide has ended");
      const taken = Number(screen.getByTestId("lanes").textContent);
      for (let i = 1; i <= Math.floor((round - 1) / 10); i++) {
        takeLane();
        await expect.poll(() => screen.getByTestId("lanes").textContent).toBe(`${taken + i}`);
      }
      answer();
      await expect.poll(() => popup()?.querySelector("input") ?? null).toBeNull();
      await quietPeriod(20, "the popup must not come back");
      expect(show, `round ${round}`).toHaveBeenCalledTimes(round);
    }
  }, 60_000);

  it("Popover: opened by its Trigger while a dismissal is unanswered, it takes focus as any open", async () => {
    // Settled after the row: the re-open waits for it, and React would hold every later row's too.
    let settle = () => {};
    const answer = new Promise<void>((resolve) => (settle = resolve));
    onCleanup(() => settle());
    render(
      <Page
        scene={scenes["Popover"]!.ui}
        change={(setOpen) => (open) => (open ? setOpen(true) : answer)}
      />,
    );
    await userEvent.click(trigger());
    await expect.poll(() => document.activeElement?.tagName).toBe("INPUT");
    await userEvent.keyboard("{Escape}");
    await expect.poll(isOpen).toBe(false);
    await userEvent.click(trigger());
    await expect.poll(isOpen).toBe(true);
    await expect.poll(() => document.activeElement?.tagName).toBe("INPUT");
  });

  it("Dialog: with a save pending, every click on Close asks a parent that refuses with reject()", async () => {
    const asked = vi.fn((_open: boolean, details: { reject: () => void }) => details.reject());
    let saved = () => {};
    onCleanup(() => saved());
    render(
      <>
        <Dialog.Root open modal={false} openChangeAction={asked}>
          <Dialog.Popup data-testid="popup" aria-label="Unsaved changes">
            <Button action={() => new Promise<void>((resolve) => (saved = resolve))}>Save</Button>
            <Dialog.Close>Close</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      </>,
    );
    await expect.poll(isOpen).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    for (const times of [1, 2, 3]) {
      await userEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(asked).toHaveBeenCalledTimes(times);
      expect(isOpen()).toBe(true);
    }
  });
});

// Conventions 3.9.5, "A dismissal that overtakes a part's close", with the platform's own dismissal.
describe("a dismissal while a Close part's openChangeAction(false) runs, and that close fails", () => {
  const overlays = {
    "Dialog, Escape": {
      ui: (root: ComponentProps<typeof Dialog.Root>) => (
        <Dialog.Root {...root}>
          <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
          <Dialog.Popup data-testid="popup" aria-label="Edit">
            <Dialog.Close data-testid="close">Close</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      ),
      dismiss: () => userEvent.keyboard("{Escape}"),
    },
    "Popover, a click outside": {
      ui: (root: ComponentProps<typeof Dialog.Root>) => (
        <Popover.Root {...(root as ComponentProps<typeof Popover.Root>)}>
          <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            <Popover.Close data-testid="close">Close</Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      ),
      dismiss: pressOutside,
    },
  };
  for (const [name, { ui, dismiss }] of Object.entries(overlays))
    for (const mode of ["controlled", "uncontrolled"] as const)
      it(`${name}, ${mode}: told once after the failure; the popup never comes back`, async () => {
        const errors = errorProbe();
        const error = new Error("not saved");
        const heard: string[] = [];
        let fail = () => {};
        function App() {
          const [open, setOpen] = useState(false);
          return (
            <ErrorWatch probe={errors}>
              <div style={{ minHeight: "90vh" }}>
                {ui({
                  ...(mode === "controlled" ? { open } : { defaultOpen: false }),
                  openChangeAction: async (next, { kind, reason }) => {
                    heard.push(`${next} ${kind} ${reason}`);
                    if (!next && kind === "request") {
                      await new Promise((_, reject) => (fail = () => reject(error)));
                    }
                    setOpen(next);
                  },
                })}
              </div>
            </ErrorWatch>
          );
        }
        render(<App />);
        await userEvent.click(trigger());
        await expect.poll(isOpen).toBe(true);
        await userEvent.click(screen.getByTestId("close"));
        await dismiss();
        await expect.poll(isOpen).toBe(false);
        const stop = watchFrames();
        await quietPeriod(100, "the popup must stay hidden while the close runs");
        expect(heard).toEqual(["true request activate", "false request activate"]);
        fail();
        await expect.poll(() => heard.length).toBe(3);
        await quietPeriod(150, "the popup must not come back, nor the action be called again");
        expect(heard[2]).toBe("false fact dismiss");
        expect(heard).toHaveLength(3);
        expect(stop()).not.toContain(true);
        expectReported(errors, error);
        await expect.poll(() => trigger().hasAttribute("data-pending")).toBe(false);
      });

  it("the click that dismisses a Popover opens another one: the failure leaves that one open, with the focus in its field", async () => {
    const errors = errorProbe();
    const error = new Error("not saved");
    const facts = vi.fn();
    let fail = () => {};
    function App() {
      const [open, setOpen] = useState(false);
      return (
        <ErrorWatch probe={errors}>
          <Popover.Root
            open={open}
            openChangeAction={async (next, { kind }) => {
              if (kind === "fact") facts(next);
              else if (!next) await new Promise((_, reject) => (fail = () => reject(error)));
              setOpen(next);
            }}
          >
            <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="First" side="right">
              <Popover.Close data-testid="close">Close</Popover.Close>
            </Popover.Popup>
          </Popover.Root>
          <div style={{ height: 200 }} />
          <Popover.Root defaultOpen={false}>
            <Popover.Trigger data-testid="other">Other</Popover.Trigger>
            <Popover.Popup data-testid="other-popup" aria-label="Second" side="right">
              <input aria-label="Name" />
            </Popover.Popup>
          </Popover.Root>
        </ErrorWatch>
      );
    }
    render(<App />);
    const otherOpen = () => screen.getByTestId("other-popup").matches(":popover-open");
    await userEvent.click(trigger());
    await expect.poll(isOpen).toBe(true);
    await userEvent.click(screen.getByTestId("close"));
    await userEvent.click(screen.getByTestId("other"));
    await expect.poll(otherOpen).toBe(true);
    expect(isOpen()).toBe(false);
    const field = screen.getByLabelText("Name");
    await expect.poll(() => document.activeElement).toBe(field);
    const stop = watchFrames();
    fail();
    await expect.poll(() => facts.mock.calls).toEqual([[false]]);
    await quietPeriod(150, "the first popup must not come back");
    expect(stop()).not.toContain(true);
    expect(otherOpen()).toBe(true);
    expect(document.activeElement).toBe(field);
    expectReported(errors, error);
  });
});
