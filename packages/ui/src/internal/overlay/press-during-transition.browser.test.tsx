// #333: a press on a popup while a view transition animates it. The browser does not hit-test an
// element it paints as a snapshot, so the press lands on `<html>` (conventions, "Input during a
// view transition", item 1) and light dismiss takes it for one outside. These rows pin what
// happens TODAY, in every engine, and the platform facts a fix can rely on; the findings and the
// recommendation are in memo/developer/issue-333.md. A fix changes the "closes" rows.
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { startTransition, useState, ViewTransition } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mouse } from "../../__tests__/browser-commands.js";
import {
  addStyle,
  leaveActEnvironment,
  onCleanup,
  sleep,
} from "../../__tests__/browser-helpers.js";
import { Dialog } from "../../dialog/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { Popover } from "../../popover/index.js";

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
  .other { position: fixed; left: 320px; top: 10px; }
  /* Long, so that the press always lands inside it; each test cuts it at its end. */
  ::view-transition-old(*), ::view-transition-new(*) { animation: 5s both press-fade; }
  @keyframes press-fade { from { opacity: 0.5; } }
`;
const NO_POINTER = "::view-transition { pointer-events: none; }";

const byId = (id: string) => screen.getByTestId(id);
const isOpen = () => byId("popup").matches(":popover-open, dialog[open]");

interface Calls {
  readonly fact: (open: boolean, details: { readonly reason: string }) => void;
  readonly item: () => void;
  readonly behind: () => void;
}

const popupProps = { "data-testid": "popup", className: "popup", transition: "pop" } as const;
const triggerProps = { "data-testid": "trigger", className: "trigger" } as const;
const itemProps = { "data-testid": "item", className: "item" } as const;

const parts: Record<
  "Popover" | "MultiSelect" | "Dialog" | "modal Dialog",
  (c: Calls) => ReactNode
> = {
  Popover: ({ fact, item }) => (
    <Popover.Root onOpenChange={fact}>
      <Popover.Trigger {...triggerProps}>Open</Popover.Trigger>
      <Popover.Popup {...popupProps} aria-label="Popup">
        <button {...itemProps} onClick={item}>
          Item
        </button>
      </Popover.Popup>
    </Popover.Root>
  ),
  MultiSelect: ({ fact, item }) => (
    <MultiSelect.Root onOpenChange={fact} valueChangeAction={item}>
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
  Dialog: ({ fact, item }) => (
    <Dialog.Root modal={false} onOpenChange={fact}>
      <Dialog.Trigger {...triggerProps}>Open</Dialog.Trigger>
      <Dialog.Popup {...popupProps} aria-label="Popup" lightDismiss>
        <button {...itemProps} onClick={item}>
          Item
        </button>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "modal Dialog": ({ fact, item }) => (
    <Dialog.Root onOpenChange={fact}>
      <Dialog.Trigger {...triggerProps}>Open</Dialog.Trigger>
      <Dialog.Popup {...popupProps} aria-label="Popup" lightDismiss>
        <button {...itemProps} onClick={item}>
          Item
        </button>
      </Dialog.Popup>
    </Dialog.Root>
  ),
};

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

function setup(part: keyof typeof parts, css = "") {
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

describe("a press on a popup while its own opening animates (#333)", () => {
  it.each(["Popover", "MultiSelect", "Dialog"] as const)(
    "%s: lands on <html> and closes the popup",
    async (part) => {
      const calls = setup(part);
      byId("trigger").click();
      await animating();
      const presses = recordPresses();
      await mouse.click(...ITEM);
      await finish();
      expect(presses).toEqual([document.documentElement]);
      expect(isOpen()).toBe(false);
      expect(calls.fact.mock.calls.map(([open, { reason }]) => [open, reason])).toEqual([
        [false, "dismiss"],
      ]);
      expect(calls.item).not.toHaveBeenCalled();
      expect(calls.behind).not.toHaveBeenCalled();
    },
  );

  it.each(["Popover", "Dialog"] as const)(
    "%s: with `pointer-events: none` it still closes, and what is behind is clicked",
    async (part) => {
      const calls = setup(part, NO_POINTER);
      byId("trigger").click();
      await animating();
      await mouse.click(...ITEM);
      await finish();
      expect(isOpen()).toBe(false);
      expect(calls.item).not.toHaveBeenCalled();
      expect(calls.behind).toHaveBeenCalledTimes(1);
    },
  );

  it("modal Dialog: stays open, the item is not clicked", async () => {
    const calls = setup("modal Dialog");
    byId("trigger").click();
    await animating();
    const presses = recordPresses();
    await mouse.click(...ITEM);
    await finish();
    expect(presses).toEqual([byId("popup")]);
    expect(isOpen()).toBe(true);
    expect(calls.fact).not.toHaveBeenCalled();
    expect(calls.item).not.toHaveBeenCalled();
  });
});

describe("a press on an open popup while something else animates (#333)", () => {
  it("another React boundary: the item is clicked", async () => {
    const calls = setup("Popover");
    await openAndRest();
    bump();
    await animating();
    await mouse.click(...ITEM);
    await finish();
    expect(calls.item).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(true);
  });

  it("the app's own startViewTransition(): closes the popup", async () => {
    const calls = setup("Popover");
    await openAndRest();
    document.startViewTransition(() => {});
    await animating();
    const presses = recordPresses();
    await mouse.click(...ITEM);
    await finish();
    expect(presses).toEqual([document.documentElement]);
    expect(isOpen()).toBe(false);
    expect(calls.item).not.toHaveBeenCalled();
  });
});

describe("platform: the transition cut at the press", () => {
  it("light dismiss leaves the popup open, and the next click reaches the item", async () => {
    const calls = setup("Popover");
    byId("trigger").click();
    await animating();
    const cut = () => document.activeViewTransition?.skipTransition();
    window.addEventListener("pointerdown", cut, { capture: true, once: true });
    onCleanup(() => window.removeEventListener("pointerdown", cut, true));
    await mouse.click(...ITEM);
    await finish();
    expect(isOpen()).toBe(true);
    expect(calls.fact).not.toHaveBeenCalled();
    // The click of a mouse press that began on <html> goes to <html>.
    expect(calls.item).not.toHaveBeenCalled();
    await mouse.click(...ITEM);
    await vi.waitFor(() => expect(calls.item).toHaveBeenCalledTimes(1));
    expect(isOpen()).toBe(true);
  });
});
