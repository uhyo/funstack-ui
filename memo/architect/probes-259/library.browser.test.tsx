// Probe for #259: what the library does today (and with a prototype) when a container closes or
// a boundary inside a shown container hides, with a popup open inside. Reports through a failing row.
import { act, render, screen } from "@testing-library/react";
import { StrictMode, Suspense, use, useState } from "react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { addStyle, flushFor } from "../__tests__/browser-helpers.js";
import { browserName } from "../__tests__/engine.js";
import { Collapsible } from "../collapsible/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Menu } from "../menu/index.js";
import { Popover } from "../popover/index.js";
import { Tabs } from "../tabs/index.js";

const lines: string[] = [];
(globalThis as { __p259?: string }).__p259 =
  (import.meta as unknown as { env: Record<string, string | undefined> }).env["VITE_P259"] ?? "on";
type Och = (open: boolean, details: { reason: string }) => void;
const calls = (fn: ReturnType<typeof vi.fn<Och>>) =>
  fn.mock.calls.map(([open, d]) => `${open}:${d.reason}`).join(",") || "none";
const q = (id: string) => screen.queryByTestId(id);
const shown = (id: string) => {
  const e = q(id);
  if (e === null) return "unmounted";
  if (e instanceof HTMLDialogElement && !e.hasAttribute("popover"))
    return e.open ? "shown" : "hidden";
  return e.matches(":popover-open") ? "shown" : "hidden";
};
const dataOpen = (id: string) => {
  const e = q(id);
  return e === null ? "unmounted" : e.hasAttribute("data-open") ? "data-open" : "closed";
};
const activeName = () =>
  document.activeElement?.getAttribute("data-testid") || document.activeElement?.tagName;

const EXIT_CSS = `
  [data-testid="outer"] { transition: opacity 300ms, display 300ms allow-discrete, overlay 300ms allow-discrete; opacity: 0; }
  [data-testid="outer"]:popover-open { opacity: 1; }
`;

const innerPopover = (och: Och, extra?: ReactNode) => (
  <Popover.Root defaultOpen onOpenChange={och}>
    <Popover.Trigger data-testid="inner-trigger">Inner</Popover.Trigger>
    <Popover.Popup data-testid="inner">
      <Popover.Title>Inner</Popover.Title>
      <button type="button" data-testid="inner-button">
        Apply
      </button>
      {extra}
    </Popover.Popup>
  </Popover.Root>
);

// --- B1: Popover in a Popover container that the library closes -------------------------------
for (const keepMounted of [false, true]) {
  for (const mode of ["plain", "cssExit", "transition"] as const) {
    it(`B1 Popover in Popover keepMounted=${keepMounted} ${mode}`, async () => {
      if (mode === "cssExit") addStyle(EXIT_CSS);
      const och = vi.fn<Och>();
      const inner = innerPopover(och);
      const Harness = ({ open }: { open: boolean }) => (
        <Popover.Root open={open} onOpenChange={() => {}}>
          <Popover.Trigger data-testid="outer-trigger">Outer</Popover.Trigger>
          <Popover.Popup
            data-testid="outer"
            keepMounted={keepMounted}
            transition={mode === "transition" ? "none" : undefined}
          >
            <Popover.Title>Outer</Popover.Title>
            {inner}
          </Popover.Popup>
        </Popover.Root>
      );
      const { rerender } = render(<Harness open />);
      await flushFor(60);
      const before = `${shown("outer")}/${shown("inner")}`;
      rerender(<Harness open={false} />);
      await flushFor(30);
      const mid = `${shown("outer")}/${shown("inner")} calls=${calls(och)} trigger=${dataOpen("inner-trigger")}`;
      await flushFor(500);
      const closed = `${shown("outer")}/${shown("inner")} calls=${calls(och)} trigger=${dataOpen("inner-trigger")}`;
      rerender(<Harness open />);
      await flushFor(100);
      const reopened = `${shown("outer")}/${shown("inner")} calls=${calls(och)} trigger=${dataOpen("inner-trigger")}`;
      lines.push(
        `B1 keepMounted=${keepMounted} ${mode}: before=${before} | 30ms=${mid} | closed=${closed} | reopened=${reopened}`,
      );
    });
  }
}

// --- B2: a boundary hides inside something that stays shown ----------------------------------
for (const container of ["page", "Dialog", "Popover"] as const) {
  for (const innerKind of ["Popover", "Dialog", "modal Dialog"] as const) {
    it(`B2 keepMounted Tabs panel in ${container}, nested ${innerKind}`, async () => {
      const och = vi.fn<Och>();
      const inner =
        innerKind === "Popover" ? (
          innerPopover(och)
        ) : (
          <Dialog.Root defaultOpen modal={innerKind === "modal Dialog"} onOpenChange={och}>
            <Dialog.Trigger data-testid="inner-trigger">Inner</Dialog.Trigger>
            <Dialog.Popup data-testid="inner">
              <Dialog.Title>Inner</Dialog.Title>
              <button type="button" data-testid="inner-button">
                Apply
              </button>
            </Dialog.Popup>
          </Dialog.Root>
        );
      const tabs = (value: string) => (
        <Tabs.Root value={value}>
          <Tabs.List>
            <Tabs.Tab value="a" data-testid="tab-a">
              A
            </Tabs.Tab>
            <Tabs.Tab value="b" data-testid="tab-b">
              B
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a" keepMounted>
            {inner}
          </Tabs.Panel>
          <Tabs.Panel value="b" keepMounted>
            <button type="button">in b</button>
          </Tabs.Panel>
        </Tabs.Root>
      );
      const Harness = ({ value }: { value: string }) =>
        container === "page" ? (
          tabs(value)
        ) : container === "Dialog" ? (
          <Dialog.Root defaultOpen>
            <Dialog.Popup data-testid="outer">
              <Dialog.Title>Outer</Dialog.Title>
              {tabs(value)}
            </Dialog.Popup>
          </Dialog.Root>
        ) : (
          <Popover.Root defaultOpen>
            <Popover.Trigger>Outer</Popover.Trigger>
            <Popover.Popup data-testid="outer">
              <Popover.Title>Outer</Popover.Title>
              {tabs(value)}
            </Popover.Popup>
          </Popover.Root>
        );
      const { rerender } = render(<Harness value="a" />);
      await flushFor(60);
      const before = shown("inner");
      screen.getByTestId("tab-a").focus();
      rerender(<Harness value="b" />);
      await flushFor(60);
      const hiddenState = `${shown("inner")} modal=${q("inner")?.matches(":modal")} width=${q("inner")?.getBoundingClientRect().width} calls=${calls(och)}`;
      const focusBefore = activeName();
      rerender(<Harness value="a" />);
      await flushFor(60);
      const back = `${shown("inner")} calls=${calls(och)} focus ${focusBefore}->${activeName()}`;
      rerender(<Harness value="b" />);
      await flushFor(60);
      await userEvent.keyboard("{Escape}");
      await flushFor(60);
      const afterEscape = `inner=${shown("inner")} outer=${container === "page" ? "-" : shown("outer")} calls=${calls(och)}`;
      lines.push(
        `B2 ${container} > Tabs > ${innerKind}: before=${before} | panel hidden: ${hiddenState} | back: ${back} | hidden again + Escape: ${afterEscape}`,
      );
    });
  }
}

// --- B3: a Suspense boundary shows its fallback again -----------------------------------------
it("B3 Suspense fallback shown again around an open Popover", async () => {
  const och = vi.fn<Och>();
  const inner = innerPopover(och);
  let resolve!: () => void;
  const pending = new Promise<void>((r) => {
    resolve = r;
  });
  const Sus = ({ wait }: { wait: boolean }) => {
    if (wait) use(pending);
    return null;
  };
  const Harness = ({ wait }: { wait: boolean }) => (
    <Suspense fallback={<p data-testid="fallback">loading</p>}>
      {inner}
      <Sus wait={wait} />
    </Suspense>
  );
  const { rerender } = render(<Harness wait={false} />);
  await flushFor(60);
  const before = shown("inner");
  const plog: string[] = [];
  (globalThis as { __p259log?: string[] }).__p259log = plog;
  rerender(<Harness wait />);
  await flushFor(60);
  plog.push("--reveal--");
  const during = `${shown("inner")} fallback=${q("fallback") !== null} width=${q("inner")?.getBoundingClientRect().width} calls=${calls(och)}`;
  await act(async () => {
    resolve();
    await pending;
  });
  await flushFor(200);
  const byRetry = q("fallback") === null;
  if (!byRetry) {
    rerender(<Harness wait={false} />);
    await flushFor(100);
  }
  plog.push(`byRetry=${byRetry} focus=${activeName()}`);
  lines.push(
    `B3 Suspense: before=${before} | fallback: ${during} | revealed: ${shown("inner")} calls=${calls(och)} fallback=${q("fallback") !== null} log=${plog.join(" ; ")}`,
  );
  (globalThis as { __p259log?: string[] }).__p259log = undefined;
});

// --- B4: focus-bound kinds inside a keepMounted Dialog closed by the library, focus inside -----
for (const kind of ["Menu", "Combobox"] as const) {
  for (const containerKind of ["Dialog", "Popover"] as const) {
    it(`B4 ${kind} with focus inside, keepMounted ${containerKind} closed by the library`, async () => {
      const och = vi.fn<Och>();
      const inner =
        kind === "Menu" ? (
          <Menu.Root onOpenChange={och}>
            <Menu.Trigger data-testid="inner-trigger">Actions</Menu.Trigger>
            <Menu.Popup data-testid="inner">
              <Menu.Item data-testid="item">Rename</Menu.Item>
              <Menu.Item>Delete</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        ) : (
          <Combobox.Root onOpenChange={och}>
            <Combobox.Label>Command</Combobox.Label>
            <Combobox.Input data-testid="inner-trigger" />
            <Combobox.Popup data-testid="inner">
              <Combobox.List>
                <Combobox.Option value="copy">Copy</Combobox.Option>
                <Combobox.Option value="paste">Paste</Combobox.Option>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Root>
        );
      const Harness = ({ open }: { open: boolean }) =>
        containerKind === "Dialog" ? (
          <Dialog.Root open={open} onOpenChange={() => {}}>
            <Dialog.Popup data-testid="outer" keepMounted>
              <Dialog.Title>Outer</Dialog.Title>
              {inner}
            </Dialog.Popup>
          </Dialog.Root>
        ) : (
          <Popover.Root open={open} onOpenChange={() => {}}>
            <Popover.Trigger data-testid="outer-trigger">Outer</Popover.Trigger>
            <Popover.Popup data-testid="outer" keepMounted>
              <Popover.Title>Outer</Popover.Title>
              {inner}
            </Popover.Popup>
          </Popover.Root>
        );
      const { rerender } = render(<Harness open />);
      await flushFor(60);
      if (kind === "Menu") {
        screen.getByTestId("inner-trigger").focus();
        await userEvent.keyboard("{Enter}");
      } else {
        screen.getByTestId("inner-trigger").focus();
        await userEvent.keyboard("{ArrowDown}");
      }
      await flushFor(80);
      const before = `${shown("inner")} focus=${activeName()} calls=${calls(och)}`;
      och.mockClear();
      rerender(<Harness open={false} />);
      await flushFor(200);
      const closed = `${shown("outer")}/${shown("inner")} calls=${calls(och)} focus=${activeName()}`;
      rerender(<Harness open />);
      await flushFor(100);
      lines.push(
        `B4 ${kind} in keepMounted ${containerKind}: before=${before} | closed: ${closed} | reopened: ${shown("outer")}/${shown("inner")} calls=${calls(och)} focus=${activeName()}`,
      );
    });
  }
}

// --- B5: a root menu closed by the library with a submenu open ---------------------------------
for (const keepMounted of [false, true]) {
  for (const mode of ["plain", "transition"] as const) {
    it(`B5 submenu open, root Menu closed by the library keepMounted=${keepMounted} ${mode}`, async () => {
      const och = vi.fn<Och>();
      const sub = (
        <Menu.Root defaultOpen onOpenChange={och}>
          <Menu.SubmenuTrigger data-testid="inner-trigger">Move to</Menu.SubmenuTrigger>
          <Menu.Popup data-testid="inner">
            <Menu.Item>Inbox</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      );
      const Harness = ({ open }: { open: boolean }) => (
        <Menu.Root open={open} onOpenChange={() => {}}>
          <Menu.Trigger data-testid="outer-trigger">Actions</Menu.Trigger>
          <Menu.Popup
            data-testid="outer"
            keepMounted={keepMounted}
            transition={mode === "transition" ? "none" : undefined}
          >
            <Menu.Item>Rename</Menu.Item>
            {sub}
          </Menu.Popup>
        </Menu.Root>
      );
      const { rerender } = render(<Harness open />);
      await flushFor(60);
      const before = `${shown("outer")}/${shown("inner")}`;
      rerender(<Harness open={false} />);
      await flushFor(200);
      const closed = `${shown("outer")}/${shown("inner")} calls=${calls(och)} trigger=${dataOpen("inner-trigger")}`;
      rerender(<Harness open />);
      await flushFor(100);
      lines.push(
        `B5 keepMounted=${keepMounted} ${mode}: before=${before} | closed=${closed} | reopened=${shown("outer")}/${shown("inner")} calls=${calls(och)} focus=${activeName()}`,
      );
    });
  }
}

// --- B6: StrictMode, a defaultOpen Popover: toggles and focus ---------------------------------
it("B6 StrictMode defaultOpen Popover", async () => {
  const och = vi.fn<Och>();
  let toggles = 0;
  const listener = (event: Event) => {
    if ((event.target as Element).getAttribute?.("data-testid") === "inner") toggles++;
  };
  document.addEventListener("toggle", listener, true);
  const view = render(<StrictMode>{innerPopover(och)}</StrictMode>);
  await flushFor(80);
  lines.push(
    `B6 StrictMode: ${shown("inner")} toggles=${toggles} focus=${activeName()} calls=${calls(och)}`,
  );
  document.removeEventListener("toggle", listener, true);
  view.unmount();
});

// --- B7: a Popup unmounted while open (conditional render) ------------------------------------
it("B7 an open Popover unmounted by its parent", async () => {
  const och = vi.fn<Och>();
  let events = 0;
  const listener = (event: Event) => {
    if ((event.target as Element).getAttribute?.("data-testid") === "inner") events++;
  };
  document.addEventListener("beforetoggle", listener, true);
  const inner = innerPopover(och);
  const Harness = ({ on }: { on: boolean }) => (on ? inner : null);
  const { rerender } = render(<Harness on />);
  await flushFor(60);
  events = 0;
  rerender(<Harness on={false} />);
  await flushFor(60);
  lines.push(`B7 unmount while open: beforetoggle events=${events} calls=${calls(och)}`);
  document.removeEventListener("beforetoggle", listener, true);
});

// --- B8: a JS-free Popover (no Root props) inside a layer or boundary that hides ---------------
for (const where of ["keepMounted Dialog", "keepMounted Tabs panel", "Collapsible"] as const) {
  it(`B8 JS-free Popover inside a ${where} that hides`, async () => {
    const inner = (
      <Popover.Root>
        <Popover.Trigger data-testid="inner-trigger">Inner</Popover.Trigger>
        <Popover.Popup data-testid="inner">
          <Popover.Title>Inner</Popover.Title>
        </Popover.Popup>
      </Popover.Root>
    );
    const Harness = ({ on }: { on: boolean }) =>
      where === "keepMounted Dialog" ? (
        <Dialog.Root open={on} modal={false} onOpenChange={() => {}}>
          <Dialog.Popup data-testid="outer" keepMounted>
            <Dialog.Title>Outer</Dialog.Title>
            {inner}
          </Dialog.Popup>
        </Dialog.Root>
      ) : where === "keepMounted Tabs panel" ? (
        <Tabs.Root value={on ? "a" : "b"}>
          <Tabs.List>
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a" keepMounted>
            {inner}
          </Tabs.Panel>
          <Tabs.Panel value="b" keepMounted>
            b
          </Tabs.Panel>
        </Tabs.Root>
      ) : (
        <Collapsible.Root open={on} onOpenChange={() => {}}>
          <Collapsible.Trigger>More</Collapsible.Trigger>
          <Collapsible.Panel>{inner}</Collapsible.Panel>
        </Collapsible.Root>
      );
    const { rerender } = render(<Harness on />);
    await flushFor(60);
    (screen.getByTestId("inner") as HTMLElement).showPopover();
    await flushFor(60);
    const before = `${shown("inner")} trigger=${dataOpen("inner-trigger")}`;
    rerender(<Harness on={false} />);
    await flushFor(200);
    const hiddenState = `${shown("inner")} checkVisibility=${q("inner")?.checkVisibility()} trigger=${dataOpen("inner-trigger")}`;
    rerender(<Harness on />);
    await flushFor(100);
    lines.push(
      `B8 JS-free Popover in ${where}: before=${before} | hidden: ${hiddenState} | back: ${shown("inner")} trigger=${dataOpen("inner-trigger")}`,
    );
  });
}

// --- B9: library popups inside a Collapsible / Accordion panel that closes --------------------
for (const innerKind of ["Popover", "modal Dialog"] as const) {
  it(`B9 library ${innerKind} inside a Collapsible that closes`, async () => {
    const och = vi.fn<Och>();
    const inner =
      innerKind === "Popover" ? (
        innerPopover(och)
      ) : (
        <Dialog.Root defaultOpen onOpenChange={och}>
          <Dialog.Popup data-testid="inner">
            <Dialog.Title>Inner</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Root>
      );
    const Harness = ({ on }: { on: boolean }) => (
      <Collapsible.Root open={on} onOpenChange={() => {}}>
        <Collapsible.Trigger>More</Collapsible.Trigger>
        <Collapsible.Panel>{inner}</Collapsible.Panel>
      </Collapsible.Root>
    );
    const { rerender } = render(<Harness on />);
    await flushFor(60);
    const before = shown("inner");
    rerender(<Harness on={false} />);
    await flushFor(200);
    const hiddenState = `${shown("inner")} checkVisibility=${q("inner")?.checkVisibility()} modal=${q("inner")?.matches(":modal")} calls=${calls(och)}`;
    lines.push(`B9 ${innerKind} in Collapsible: before=${before} | collapsed: ${hiddenState}`);
  });
}
it("B9b a defaultOpen Popover mounted inside a closed Collapsible", async () => {
  const och = vi.fn<Och>();
  render(
    <Collapsible.Root defaultOpen={false}>
      <Collapsible.Trigger>More</Collapsible.Trigger>
      <Collapsible.Panel>{innerPopover(och)}</Collapsible.Panel>
    </Collapsible.Root>,
  );
  await flushFor(100);
  lines.push(
    `B9b defaultOpen Popover in a closed Collapsible: ${shown("inner")} checkVisibility=${q("inner")?.checkVisibility()}`,
  );
});

it(`report ${browserName}`, () => {
  expect(lines.join("\n")).toBe("");
});

export const unused = useState;
