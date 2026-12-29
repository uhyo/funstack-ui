// #329 step 4 (conventions 3.9.1, 3.9.4, 3.9.14): a controlled overlay with one callback, with the
// platform's own Escape and light dismiss. The rows of every overlay are in
// overlay-one-callback-suite.tsx (jsdom); these assert what the user sees: when the popup is in the
// top layer, frame by frame, and where focus is. Outside React's act environment.
import { render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import { userEvent } from "vitest/browser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Menu } from "../menu/index.js";
import { Popover } from "../popover/index.js";
import { leaveActEnvironment, onCleanup, quietPeriod } from "./browser-helpers.js";
import { mouse } from "./browser-commands.js";

type Change = (open: boolean, details: { readonly reason: string }) => unknown;
interface SceneProps {
  readonly root: {
    readonly open: boolean;
    readonly openChangeAction?: Change;
    readonly onOpenChange?: Change;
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
  prop = "openChangeAction",
}: {
  readonly scene: ComponentType<SceneProps>;
  readonly change: (setOpen: (open: boolean) => void) => Change;
  readonly prop?: "openChangeAction" | "onOpenChange";
}): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ minHeight: "90vh" }}>
      <Scene root={{ open, [prop]: change(setOpen) }} />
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
    for (const prop of ["openChangeAction", "onOpenChange"] as const)
      it(`${name}, ${prop}={setOpen}: the Trigger, Escape and a press outside, each told once`, async () => {
        const heard = vi.fn<Change>();
        render(
          <Page
            scene={ui}
            prop={prop}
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
    render(
      <Page
        scene={scenes["Popover"]!.ui}
        change={(setOpen) => (open) => (open ? setOpen(true) : new Promise<void>(() => {}))}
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
