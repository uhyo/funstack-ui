// #260: the browser's close-watcher grouping (design/overlay-open-state.md 3.9.16, the Escape
// row; conventions 15 "Against the native close watchers"). HTML puts a close watcher that is
// established without a user activation into the last close-watcher group, and a close request
// closes a whole group. So nested layers a page shows by itself before the user's first
// interaction (both `defaultOpen` at hydration) close together on one Escape, as the raw
// platform's do; the library leaves that rule alone. Once the user has interacted before the
// layers are shown, each layer has its own group and one Escape closes one layer.
//
// Each row runs in a fresh same-origin iframe: a document no user has interacted with. The raw
// rows pin the platform rule the library's rows depend on.
import { act } from "@testing-library/react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { commands, userEvent } from "vitest/browser";
import { toPagePoint } from "../../__tests__/browser-commands.js";
import {
  flushFor,
  leaveActEnvironment,
  onCleanup,
  quietPeriod,
  settle,
} from "../../__tests__/browser-helpers.js";
import { browserName } from "../../__tests__/engine.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
import { Popover } from "../../popover/index.js";

type Report = (open: boolean, details: { reason: string }) => void;

/** A fresh same-origin iframe with `html` in `#root` and a click target `#activate` above it. */
async function frame(html: string): Promise<HTMLIFrameElement> {
  const iframe = document.createElement("iframe");
  iframe.style.width = "600px";
  iframe.style.height = "400px";
  iframe.srcdoc =
    `<!doctype html><button id="activate" style="width:120px;height:40px">Page</button>` +
    `<div id="root">${html}</div>`;
  const loaded = new Promise((resolve) => (iframe.onload = resolve));
  document.body.append(iframe);
  onCleanup(() => iframe.remove());
  await loaded;
  return iframe;
}

/** A real left click on `element` inside `iframe`: a user activation in the frame's document. */
async function clickInFrame(iframe: HTMLIFrameElement, element: Element): Promise<void> {
  const frameRect = iframe.getBoundingClientRect();
  const r = element.getBoundingClientRect();
  const { x, y } = toPagePoint(
    frameRect.left + iframe.clientLeft + r.left + r.width / 2,
    frameRect.top + iframe.clientTop + r.top + r.height / 2,
  );
  const win = iframe.contentWindow!;
  const handled = new Promise<void>((resolve) => {
    win.addEventListener("pointerup", () => setTimeout(resolve, 0), { capture: true, once: true });
  });
  await commands.mouse("click", x, y);
  await handled;
}

const isShown = (element: Element): boolean =>
  element.matches(":popover-open") ||
  (element.tagName === "DIALOG" && (element as HTMLDialogElement).open);

async function escape(): Promise<void> {
  await userEvent.keyboard("{Escape}");
}

describe("the platform: close watchers established without a user activation", () => {
  const RAW = `<div popover id="outer"><button>Outer</button><div popover id="inner"><input aria-label="x"></div></div>`;
  const RAW_DIALOG = `<dialog id="outer"><button>Outer</button><div popover id="inner"><input aria-label="x"></div></dialog>`;

  for (const [name, html] of [
    ["auto popover in auto popover", RAW],
    ["auto popover in modal dialog", RAW_DIALOG],
  ] as const) {
    it(`${name}: one Escape closes both`, async () => {
      const iframe = await frame(html);
      const doc = iframe.contentDocument!;
      const outer = doc.getElementById("outer")!;
      const inner = doc.getElementById("inner")!;
      if (outer.tagName === "DIALOG") (outer as HTMLDialogElement).showModal();
      else outer.showPopover();
      inner.showPopover();
      doc.querySelector("input")!.focus();
      await escape();
      await settle(() => {
        expect(isShown(inner)).toBe(false);
        expect(isShown(outer)).toBe(false);
      });
    });

    it(`${name}: after a click, one Escape closes one layer`, async () => {
      const iframe = await frame(html);
      const doc = iframe.contentDocument!;
      await clickInFrame(iframe, doc.getElementById("activate")!);
      const outer = doc.getElementById("outer")!;
      const inner = doc.getElementById("inner")!;
      if (outer.tagName === "DIALOG") (outer as HTMLDialogElement).showModal();
      else outer.showPopover();
      inner.showPopover();
      doc.querySelector("input")!.focus();
      await escape();
      await settle(() => expect(isShown(inner)).toBe(false));
      expect(isShown(outer)).toBe(true);
      await escape();
      await settle(() => expect(isShown(outer)).toBe(false));
    });
  }
});

interface Case {
  readonly name: string;
  /** The outer popup is a modal Dialog: Chromium tells its `close` before the inner `toggle`. */
  readonly dialog: boolean;
  readonly render: (outer: Report, inner: Report) => ReactNode;
}

const CASES: readonly Case[] = [
  {
    name: "Popover in a Popover",
    dialog: false,
    render: (outer, inner) => (
      <Popover.Root defaultOpen onOpenChange={outer}>
        <Popover.Trigger>Outer</Popover.Trigger>
        <Popover.Popup aria-label="outer">
          <Popover.Root defaultOpen onOpenChange={inner}>
            <Popover.Trigger>Inner</Popover.Trigger>
            <Popover.Popup aria-label="inner">
              <input aria-label="x" />
            </Popover.Popup>
          </Popover.Root>
        </Popover.Popup>
      </Popover.Root>
    ),
  },
  {
    name: "Menu in a modal Dialog",
    dialog: true,
    render: (outer, inner) => (
      <Dialog.Root defaultOpen onOpenChange={outer}>
        <Dialog.Trigger>Outer</Dialog.Trigger>
        <Dialog.Popup aria-label="outer">
          <Menu.Root defaultOpen onOpenChange={inner}>
            <Menu.Trigger>Inner</Menu.Trigger>
            <Menu.Popup aria-label="inner">
              <Menu.Item>Rename</Menu.Item>
              <Menu.Item>Delete</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "Popover in a modal Dialog",
    dialog: true,
    render: (outer, inner) => (
      <Dialog.Root defaultOpen onOpenChange={outer}>
        <Dialog.Trigger>Outer</Dialog.Trigger>
        <Dialog.Popup aria-label="outer">
          <Popover.Root defaultOpen onOpenChange={inner}>
            <Popover.Trigger>Inner</Popover.Trigger>
            <Popover.Popup aria-label="inner">
              <input aria-label="x" />
            </Popover.Popup>
          </Popover.Root>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
];

/** Hydrates the server HTML of `c` in a fresh iframe; `activate` clicks the page first. */
async function hydrated(c: Case, activate: boolean) {
  leaveActEnvironment();
  const outerCalls: [boolean, string][] = [];
  const innerCalls: [boolean, string][] = [];
  const app = c.render(
    (open, details) => outerCalls.push([open, details.reason]),
    (open, details) => innerCalls.push([open, details.reason]),
  );
  const iframe = await frame(renderToString(app));
  const doc = iframe.contentDocument!;
  if (activate) await clickInFrame(iframe, doc.getElementById("activate")!);
  const recoverable: unknown[] = [];
  let root: Root | undefined;
  await act(async () => {
    root = hydrateRoot(doc.getElementById("root")!, app, {
      onRecoverableError: (error) => recoverable.push(error),
    });
  });
  onCleanup(() => root?.unmount());
  const outer = doc.querySelector("[aria-label=outer]")!;
  const inner = () => doc.querySelector("[aria-label=inner]");
  await settle(() => {
    expect(isShown(outer)).toBe(true);
    expect(inner() !== null && isShown(inner()!)).toBe(true);
  });
  expect(recoverable).toEqual([]);
  expect(outerCalls).toEqual([]);
  expect(innerCalls).toEqual([]);
  return { outer, inner, outerCalls, innerCalls };
}

describe("nested popups open at hydration", () => {
  for (const c of CASES) {
    it(`${c.name}, no interaction before: one Escape closes both, as the platform does`, async () => {
      const { outer, inner, outerCalls, innerCalls } = await hydrated(c, false);
      await escape();
      await settle(() => {
        expect(isShown(outer)).toBe(false);
        expect(outerCalls).toEqual([[false, "dismiss"]]);
      });
      const gone = inner();
      expect(gone === null || !isShown(gone)).toBe(true);
      await quietPeriod(100, "a late report of the inner popup");
      await flushFor();
      if (!c.dialog) {
        // A popover container: the inner `toggle` comes first, while the inner is mounted.
        expect(innerCalls).toEqual([[false, "dismiss"]]);
      } else if (browserName === "firefox") {
        expect(innerCalls).toEqual([[false, "dismiss"]]);
      } else {
        // Chromium usually fires the dialog's `close` before the inner `toggle`: the Dialog's
        // close unmounts its content, and the inner popup is a removal, which is not reported
        // (3.9.2). Under load the `toggle` came first in a full run (#270), and WebKit varies
        // too: either order is a documented outcome (overlay-open-state.md 3.9.16).
        expect([[], [[false, "dismiss"]]]).toContainEqual(innerCalls);
      }
    });

    it(`${c.name}, a click before: one Escape closes one layer`, async () => {
      const { outer, inner, outerCalls, innerCalls } = await hydrated(c, true);
      await escape();
      await settle(() => {
        expect(isShown(inner()!)).toBe(false);
        expect(innerCalls).toEqual([[false, "dismiss"]]);
      });
      await quietPeriod(100, "the outer popup closing on the same Escape");
      expect(isShown(outer)).toBe(true);
      expect(outerCalls).toEqual([]);
      await escape();
      await settle(() => {
        expect(isShown(outer)).toBe(false);
        expect(outerCalls).toEqual([[false, "dismiss"]]);
      });
      expect(innerCalls).toEqual([[false, "dismiss"]]);
    });
  }
});
