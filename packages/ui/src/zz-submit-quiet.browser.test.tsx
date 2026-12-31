// proto: overlays open in state inside a panel that a held submission renders concealed, with
// and without the shared "concealed" check (`GATE_QUIET`).
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { Dialog } from "./dialog/index.js";
import { Popover } from "./popover/index.js";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const G = globalThis as { GATE_SHOW?: boolean; GATE_NARROW?: boolean; GATE_QUIET?: boolean };
afterEach(() => {
  G.GATE_SHOW = false;
  G.GATE_NARROW = false;
  G.GATE_QUIET = undefined;
});

const inside: Record<string, ReactNode> = {
  popover: (
    <Popover.Root defaultOpen>
      <Popover.Trigger>in</Popover.Trigger>
      <Popover.Popup data-testid="in">
        <Popover.Title>in</Popover.Title>
      </Popover.Popup>
    </Popover.Root>
  ),
  "modal dialog": (
    <Dialog.Root defaultOpen>
      <Dialog.Trigger>in</Dialog.Trigger>
      <Dialog.Popup data-testid="in">
        <Dialog.Title>in</Dialog.Title>
        <button type="button">ok</button>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "non-modal dialog": (
    <Dialog.Root defaultOpen modal={false}>
      <Dialog.Trigger>in</Dialog.Trigger>
      <Dialog.Popup data-testid="in">
        <Dialog.Title>in</Dialog.Title>
        <button type="button">ok</button>
      </Dialog.Popup>
    </Dialog.Root>
  ),
};

it.each(Object.keys(inside))("%s open in state in the concealed panel", async (kind) => {
  const out: Record<string, unknown> = {};
  for (const quiet of [false, true]) {
    G.GATE_SHOW = true;
    G.GATE_NARROW = true;
    G.GATE_QUIET = quiet;
    const errors: string[] = [];
    const onError = (e: ErrorEvent) => errors.push(String(e.message));
    window.addEventListener("error", onError);
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const posts: string[] = [];
    root.render(
      <form
        onSubmit={(e) => {
          e.preventDefault();
          posts.push(new URLSearchParams(new FormData(e.currentTarget) as never).toString());
        }}
      >
        <Tabs.Root defaultValue="a">
          <Tabs.List aria-label="t">
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a">
            <input name="a" defaultValue="a" />
            {inside[kind]}
          </Tabs.Panel>
          <Tabs.Panel value="b">
            <input name="b" defaultValue="b" />
          </Tabs.Panel>
        </Tabs.Root>
        <Popover.Root>
          <Popover.Trigger data-testid="out-trigger">out</Popover.Trigger>
          <Popover.Popup data-testid="out">
            <Popover.Title>out</Popover.Title>
            <button type="submit" data-testid="save">
              Save
            </button>
          </Popover.Popup>
        </Popover.Root>
      </form>,
    );
    await sleep(400);
    const q = (id: string) => document.querySelector(`[data-testid=${id}]`) as HTMLElement;
    const isOpen = (el: HTMLElement) =>
      el.matches(":popover-open") || (el instanceof HTMLDialogElement && el.open);
    const openAtStart = isOpen(q("in"));
    (host.querySelectorAll("[role=tab]")[1] as HTMLElement).click();
    await sleep(400);
    const openWhileHidden = isOpen(q("in"));
    q("out-trigger").click();
    await sleep(300);
    const events: string[] = [];
    const onToggle = (e: Event) =>
      events.push(`${(e.target as HTMLElement).dataset.testid}:${(e as ToggleEvent).newState}`);
    document.addEventListener("toggle", onToggle, true);
    let openDuring = false;
    const watch = setInterval(() => {
      if (isOpen(q("in"))) openDuring = true;
    }, 1);
    q("save").focus();
    q("save").click();
    await sleep(600);
    clearInterval(watch);
    const afterSave = {
      posts: posts.length,
      inOpenDuring: openDuring,
      toggles: events.join(" "),
      pagePopoverStillOpen: isOpen(q("out")),
      focus: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
    };
    // Back to the tab: what was open in state is open again.
    if (isOpen(q("out"))) q("out-trigger").click();
    await sleep(200);
    (host.querySelectorAll("[role=tab]")[0] as HTMLElement).click();
    await sleep(500);
    out[`check ${quiet ? "on" : "off"}`] = {
      openAtStart,
      openWhileHidden,
      afterSave,
      openAgainOnReturn: isOpen(q("in")),
      errors,
    };
    document.removeEventListener("toggle", onToggle, true);
    window.removeEventListener("error", onError);
    root.unmount();
    host.remove();
  }
  expect(out).toEqual("see");
});
