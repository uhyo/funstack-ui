// proto dev/gaps: a tab switch with a `valueChangeAction` while a LIBRARY action is pending in panel A.
import { useState } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Button } from "./button/index.js";
import { Switch } from "./switch/index.js";
import { Tabs } from "./tabs/index.js";
import { TextField } from "./text-field/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const SAVE = 1500;

const kinds: Record<string, { node: ReactNode; start: (host: HTMLElement) => Promise<void> }> = {
  Button: {
    node: (
      <Button data-testid="go" action={async () => sleep(SAVE)}>
        save
      </Button>
    ),
    start: async (host) => (host.querySelector("[data-testid=go]") as HTMLElement).click(),
  },
  Switch: {
    node: <Switch data-testid="go" aria-label="s" checkedChangeAction={async () => sleep(SAVE)} />,
    start: async (host) => (host.querySelector("[data-testid=go]") as HTMLElement).click(),
  },
  TextField: {
    node: (
      <TextField
        data-testid="go"
        aria-label="t"
        defaultValue=""
        valueCommitAction={async () => sleep(SAVE)}
      />
    ),
    start: async (host) => {
      await userEvent.fill(host.querySelector("[data-testid=go]") as HTMLElement, "x");
      await userEvent.keyboard("{Enter}");
    },
  },
};
const modes: Record<string, object> = {
  default: {},
  kept: { keepMounted: true },
  unmount: { keepMounted: false },
};
const switches = ["ctl-sync", "ctl-async", "unc-sync", "unc-async", "unc-none"];

function App({ sw, keep, children }: { sw: string; keep: object; children: ReactNode }) {
  const [tab, setTab] = useState<string | null>("a");
  const props =
    sw === "ctl-sync"
      ? { value: tab, valueChangeAction: setTab }
      : sw === "ctl-async"
        ? {
            value: tab,
            valueChangeAction: async (v: string | null) => {
              await sleep(100);
              setTab(v);
            },
          }
        : sw === "unc-sync"
          ? { defaultValue: "a", valueChangeAction: () => {} }
          : sw === "unc-async"
            ? { defaultValue: "a", valueChangeAction: async () => sleep(100) }
            : { defaultValue: "a" };
  return (
    <Tabs.Root {...props}>
      <Tabs.List aria-label="t">
        <Tabs.Tab value="a">A</Tabs.Tab>
        <Tabs.Tab value="b">B</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="a" {...keep}>
        <span data-testid="in-a">a</span>
        {children}
      </Tabs.Panel>
      <Tabs.Panel value="b" {...keep}>
        <span data-testid="in-b">b</span>
      </Tabs.Panel>
    </Tabs.Root>
  );
}

const rows: string[] = [];
for (const [mode, keep] of Object.entries(modes)) {
  for (const sw of switches) {
    for (const [kind, { node, start }] of Object.entries(kinds)) {
      it(`${mode} ${sw} ${kind}`, async () => {
        const host = document.createElement("div");
        document.body.append(host);
        const root = createRoot(host);
        root.render(
          <App sw={sw} keep={keep}>
            {node}
          </App>,
        );
        await sleep(150);
        const tab = (i: number) => host.querySelectorAll("[role=tab]")[i] as HTMLElement;
        const shown = (id: string) =>
          (host.querySelector(`[data-testid=${id}]`) as HTMLElement | null)?.checkVisibility() ??
          false;
        const see = () => (shown("in-a") ? "A" : shown("in-b") ? "B" : "-");
        await start(host);
        const t0 = performance.now();
        const waitFor = async (want: string) => {
          const from = performance.now();
          const seen = new Set<string>();
          while (performance.now() - from < 2500) {
            const now = see();
            seen.add(now);
            if (now === want)
              return `${String(Math.round(performance.now() - from)).padStart(5)}ms (${[...seen].join("")})`;
            await frame();
          }
          return `never (${[...seen].join("")})`;
        };
        await sleep(100);
        tab(1).click();
        const toB = await waitFor("B");
        await sleep(300);
        const at = Math.round(performance.now() - t0);
        tab(0).click();
        const toA = await waitFor("A");
        rows.push(
          `${mode.padEnd(8)}${sw.padEnd(10)}${kind.padEnd(10)} toB ${toB}; back at ${String(at).padStart(4)}: toA ${toA}`,
        );
        root.unmount();
        host.remove();
        await sleep(Math.max(0, SAVE + 200 - (performance.now() - t0)));
      });
    }
  }
}
it("table", () => {
  expect(rows.join("\n")).toEqual("see");
});
