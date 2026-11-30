// Not part of the test suite. Apply hooks-prototype.diff (run7 only), copy into
// packages/ui/src/probe206b/ and run `pnpm --filter @funstack/ui exec vitest run --project jsdom
// src/probe206b/` (the browser file: `FUNSTACK_BROWSERS=chromium,firefox ... --project browser`).
// Results: memo/architect/pending-entanglement-206.md, part 2.
// Probe for #206b (architect): the dogfood run 7 scenario under each prototype mode of
// `useControllableAction` / `useActionTrigger` (the PROBE blocks there). Reports through a
// failing assertion on purpose. One 1.5 s save is
// pending; how long until an unrelated popup is shown? Not part of the suite.
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { Suspense, use, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { userEvent, server } from "vitest/browser";
import { afterEach, expect, it } from "vitest";
import { Button } from "../button/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Combobox } from "../combobox/index.js";
import { Menu } from "../menu/index.js";
import { Menubar } from "../menubar/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { Tabs } from "../tabs/index.js";
import type { Probe206Mode } from "../internal/action/use-controllable-action.js";

const SAVE_MS = 1500;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const g = globalThis as { __FSUI_206__?: Probe206Mode; IS_REACT_ACT_ENVIRONMENT?: boolean };
const $ = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

let root: Root | null = null;
let host: HTMLElement | null = null;
function mount(node: ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  root.render(node);
}
afterEach(() => {
  root?.unmount();
  host?.remove();
  root = host = null;
  g.__FSUI_206__ = undefined;
});

function AppSave() {
  const [pending, start] = useTransition();
  return <button data-testid="app-save" data-pending={pending || undefined} onClick={() => start(() => sleep(SAVE_MS))} />;
}

function Scene({ children }: { children?: ReactNode }) {
  const [text, setText] = useState("");
  return (
    <div>
      <Button data-testid="lib-save" action={() => sleep(SAVE_MS)}>save</Button>
      <AppSave />
      <Combobox.Root inputValue={text} onInputValueChange={setText}>
        <Combobox.Input data-testid="combo-input" />
        <Combobox.Popup data-testid="combo-popup">
          <Combobox.List>
            {({ query }) => ["alpha", "beta"].filter((s) => s.includes(query)).map((s) => <Combobox.Option key={s} value={s}>{s}</Combobox.Option>)}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
      <Collapsible.Root defaultOpen={false} data-testid="col">
        <Collapsible.Trigger data-testid="col-trigger">c</Collapsible.Trigger>
        <Collapsible.Panel><span data-testid="col-content">c</span></Collapsible.Panel>
      </Collapsible.Root>
      <NavigationMenu.Root aria-label="n">
        <NavigationMenu.List>
          <NavigationMenu.Item defaultOpen={false}>
            <NavigationMenu.Trigger data-testid="nav-trigger">n</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-testid="nav-popup"><NavigationMenu.Link href="#x">x</NavigationMenu.Link></NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
      <Menubar aria-label="m">
        <Menu.Root>
          <Menu.Trigger data-testid="bar-trigger">File</Menu.Trigger>
          <Menu.Popup data-testid="bar-popup"><Menu.Item>New</Menu.Item></Menu.Popup>
        </Menu.Root>
      </Menubar>
      {children}
    </div>
  );
}

const victims: Record<string, { act: () => Promise<void> | void; shown: () => boolean }> = {
  combobox: {
    act: async () => { $("combo-input")!.focus(); await userEvent.keyboard("a"); },
    shown: () => $("combo-popup")?.matches(":popover-open") ?? false,
  },
  collapsible: { act: () => $("col-trigger")!.click(), shown: () => ($("col") as HTMLDetailsElement | null)?.open === true || $("col")?.querySelector("details")?.open === true || ($("col-content")?.checkVisibility() ?? false) },
  navigationMenu: { act: () => $("nav-trigger")!.click(), shown: () => $("nav-popup")?.matches(":popover-open") ?? false },
  menubar: { act: () => $("bar-trigger")!.click(), shown: () => $("bar-popup")?.matches(":popover-open") ?? false },
};

async function until(check: () => boolean, timeout: number): Promise<number | null> {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    if (check()) return Math.round(performance.now() - start);
    await new Promise((r) => requestAnimationFrame(r));
  }
  return null;
}

const modes: Probe206Mode[] = ["status", "d", "urgent", "gate"];

it("run 7: time to show an unrelated popup while a 1.5 s save is pending", async () => {
  g.IS_REACT_ACT_ENVIRONMENT = false;
  const rows: string[] = [];
  for (const saver of ["lib-save", "app-save"]) {
    for (const mode of modes) {
      const cells: string[] = [];
      for (const [name, victim] of Object.entries(victims)) {
        g.__FSUI_206__ = mode;
        mount(<Scene />);
        await sleep(100);
        $(saver)!.click();
        await sleep(100);
        const savePending = $(saver)!.hasAttribute("data-pending");
        const t0 = performance.now();
        await victim.act();
        const waited = await until(victim.shown, 3000);
        const ms = waited === null ? "never" : Math.round(performance.now() - t0);
        cells.push(`${name}=${ms}${savePending ? "" : "(save not pending!)"}`);
        await sleep(Math.max(0, SAVE_MS + 300 - (performance.now() - t0)));
        root!.unmount(); host!.remove(); root = host = null;
      }
      rows.push(`${server.browser} saver=${saver} mode=${mode}: ${cells.join(" ")}`);
    }
  }
  expect.fail("PROBE206B\n" + rows.join("\n"));
}, 240_000);

function Slow({ p }: { p: Promise<string> }) { return <span data-testid="slow">{use(p)}</span>; }

it("suspending content of an action-less Tabs: is the fallback above the Root shown?", async () => {
  g.IS_REACT_ACT_ENVIRONMENT = false;
  const rows: string[] = [];
  for (const mode of modes) {
    for (const saving of [false, true]) {
      g.__FSUI_206__ = mode;
      const data = sleep(600).then(() => "loaded");
      mount(
        <Scene>
          <Suspense fallback={<span data-testid="fallback">fallback</span>}>
            <Tabs.Root defaultValue="a" data-testid="tabs">
              <Tabs.List>
                <Tabs.Tab value="a">A</Tabs.Tab>
                <Tabs.Tab value="b" data-testid="tab-b">B</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="a"><span data-testid="panel-a">a</span></Tabs.Panel>
              <Tabs.Panel value="b"><Slow p={data} /></Tabs.Panel>
            </Tabs.Root>
          </Suspense>
        </Scene>,
      );
      await sleep(100);
      if (saving) $("lib-save")!.click();
      await sleep(50);
      const t0 = performance.now();
      $("tab-b")!.click();
      await sleep(150);
      const during = { fallback: $("fallback") !== null, tabList: $("tab-b") !== null, selected: $("tab-b")?.getAttribute("aria-selected"), rootPending: $("tabs")?.hasAttribute("data-pending"), oldPanel: $("panel-a") !== null };
      await until(() => $("slow") !== null, 4000);
      const ms = Math.round(performance.now() - t0);
      rows.push(`${server.browser} mode=${mode} savePending=${saving}: during=${JSON.stringify(during)} contentAfter=${ms}ms`);
      await sleep(saving ? 1200 : 0);
      root!.unmount(); host!.remove(); root = host = null;
    }
  }
  expect.fail("PROBE206B-SUSPENSE\n" + rows.join("\n"));
}, 120_000);
