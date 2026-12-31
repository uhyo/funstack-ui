// proto dev/gaps: a reset of the form around Tabs starts the hidden panels again.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Slider } from "./slider/index.js";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

function Vol({ name, ...rest }: { name: string; value?: number; defaultValue?: number }) {
  return (
    <Slider.Root name={name} {...rest}>
      <Slider.Track>
        <Slider.Thumb aria-label={name} />
      </Slider.Track>
    </Slider.Root>
  );
}
function Local() {
  const [n, setN] = useState(0);
  return (
    <button type="button" data-testid="local" onClick={() => setN(n + 1)}>
      {n}
    </button>
  );
}
function App({ mode }: { mode: "default" | "kept" }) {
  const [controlled] = useState(70);
  const [def, setDef] = useState(10);
  const keep = mode === "kept" ? { keepMounted: true as const } : {};
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <button type="button" data-testid="def" onClick={() => setDef(40)}>
        def
      </button>
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" {...keep}>
          <Vol name="vol" defaultValue={def} />
          <Vol name="ctl" value={controlled} />
          <input name="plain" defaultValue="p" data-testid="plain" />
          <Local />
        </Tabs.Panel>
        <Tabs.Panel value="b" {...keep}>
          <input name="inb" defaultValue="b" />
        </Tabs.Panel>
      </Tabs.Root>
    </form>
  );
}

for (const mode of ["default", "kept"] as const) {
  for (const how of ["drop"] as const) {
    it(`gaps reset: ${mode} panels, ${how}`, async () => {
      (globalThis as { GAPS_RESET?: string }).GAPS_RESET = how;
      const host = document.createElement("div");
      document.body.append(host);
      const root = createRoot(host);
      root.render(<App mode={mode} />);
      await sleep(150);
      const form = host.querySelector("form")!;
      const tab = (i: number) => host.querySelectorAll("[role=tab]")[i] as HTMLElement;
      const read = () => {
        const d = new FormData(form);
        return `vol=${d.get("vol")} ctl=${d.get("ctl")} plain=${d.get("plain")}`;
      };
      const range = host.querySelector("input[name=vol]") as HTMLInputElement;
      range.focus();
      await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
      await userEvent.fill(host.querySelector("[data-testid=plain]") as HTMLElement, "typed");
      await userEvent.click(host.querySelector("[data-testid=local]") as HTMLElement);
      await userEvent.click(host.querySelector("[data-testid=def]") as HTMLElement);
      await userEvent.click(tab(1));
      await sleep(300);
      const before = read();
      // A cancelled reset changes nothing.
      form.addEventListener("reset", (e) => e.preventDefault(), { once: true });
      form.reset();
      await sleep(100);
      const cancelled = read();
      const t0 = performance.now();
      form.reset();
      const sync = read();
      await Promise.resolve();
      const micro = read();
      await sleep(0);
      const task = read();
      const timeline: string[] = [];
      let last = micro;
      while (performance.now() - t0 < 1500) {
        await frame();
        const now = read();
        if (now !== last) timeline.push(`${Math.round(performance.now() - t0)}ms ${now}`);
        last = now;
      }
      await userEvent.click(tab(0));
      await sleep(300);
      const back = `${read()} local=${host.querySelector("[data-testid=local]")?.textContent}`;
      root.unmount();
      host.remove();
      void timeline;
      const gone = "vol=null ctl=null plain=null";
      const fresh = "vol=40 ctl=70 plain=p";
      expect({ before, cancelled, sync, micro, back }).toEqual({
        before: "vol=13 ctl=70 plain=typed",
        cancelled: "vol=13 ctl=70 plain=typed",
        // Still there in the reset's own task, gone a microtask later.
        sync: "vol=13 ctl=70 plain=p",
        micro: gone,
        // The controlled value is the parent's, the default the latest, local state starts again.
        back: `${fresh} local=0`,
      });
      // One task later the old value is never posted: the fields are gone, or new.
      expect([gone, fresh]).toContain(task);
      expect(last).toBe(mode === "kept" ? fresh : gone);
    });
  }
}

it("gaps reset: a closed Collapsible's Slider is reset with the form", async () => {
  const { Collapsible } = await import("./collapsible/index.js");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  root.render(
    <form>
      <Collapsible.Root defaultOpen>
        <Collapsible.Trigger>more</Collapsible.Trigger>
        <Collapsible.Panel>
          <Vol name="vol" defaultValue={10} />
        </Collapsible.Panel>
      </Collapsible.Root>
    </form>,
  );
  await sleep(150);
  const form = host.querySelector("form")!;
  (host.querySelector("input[name=vol]") as HTMLInputElement).focus();
  await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
  await userEvent.click(host.querySelector("summary, button") as HTMLElement);
  await sleep(200);
  const closed = !(host.querySelector("input[name=vol]") as HTMLElement).checkVisibility();
  const before = new FormData(form).get("vol");
  form.reset();
  await sleep(100);
  const after = new FormData(form).get("vol");
  root.unmount();
  host.remove();
  expect({ closed, before, after }).toEqual({ closed: true, before: "13", after: "10" });
});

it("gaps reset: React's own reset after a form action drops the hidden panel too", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const posted: string[] = [];
  const errors: unknown[] = [];
  const spy = console.error;
  console.error = (...args: unknown[]) => {
    if (!String(args[0]).includes("not wrapped in act")) errors.push(args[0]);
  };
  root.render(
    <form
      action={async (data: FormData) => {
        posted.push(`vol=${data.get("vol")} inb=${data.get("inb")}`);
        await sleep(50);
      }}
    >
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" keepMounted>
          <Vol name="vol" defaultValue={10} />
        </Tabs.Panel>
        <Tabs.Panel value="b" keepMounted>
          <input name="inb" defaultValue="b" data-testid="inb" />
        </Tabs.Panel>
      </Tabs.Root>
    </form>,
  );
  await sleep(150);
  const form = host.querySelector("form")!;
  (host.querySelector("input[name=vol]") as HTMLInputElement).focus();
  await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
  await userEvent.click(host.querySelectorAll("[role=tab]")[1] as HTMLElement);
  await sleep(200);
  form.requestSubmit();
  await sleep(400);
  // The second record: only the visible tab is filled in.
  await userEvent.fill(host.querySelector("[data-testid=inb]") as HTMLElement, "second");
  form.requestSubmit();
  await sleep(400);
  console.error = spy;
  root.unmount();
  host.remove();
  expect({ posted, errors }).toEqual({ posted: ["vol=13 inb=b", "vol=10 inb=second"], errors: [] });
});
