// proto: a Save must not read a hidden panel that is behind the visible page.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const records: Record<number, { a: string; b: string }> = {
  1: { a: "a1", b: "b1" },
  2: { a: "a2", b: "b2" },
};

function Slow({ ms }: { ms: number }) {
  const end = performance.now() + ms;
  while (performance.now() < end);
  return null;
}
let setId: (id: number) => void = () => {};
let type: (text: string) => void = () => {};
function App({
  posted,
  keyed,
  kept,
}: {
  posted: (d: string) => void;
  keyed: boolean;
  kept: boolean;
}) {
  const [id, setIdState] = useState(1);
  const [typed, setTyped] = useState("");
  setId = setIdState;
  type = setTyped;
  const keep = kept ? { keepMounted: true as const } : {};
  return (
    <form
      key={keyed ? id : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        posted(new URLSearchParams(new FormData(e.currentTarget) as never).toString());
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Tabs.Root defaultValue="b">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" {...keep}>
          <input name="a" value={records[id]!.a + typed} onChange={() => {}} />
        </Tabs.Panel>
        <Tabs.Panel value="b" {...keep}>
          <input name="b" value={records[id]!.b} onChange={() => {}} required />
          {Array.from({ length: 10 }, (_, i) => (
            <Slow key={i} ms={20} />
          ))}
        </Tabs.Panel>
      </Tabs.Root>
      <button type="submit">Save</button>
    </form>
  );
}

for (const keyed of [false, true]) {
  for (const kept of [false, true]) {
    it(`gap: keyed ${keyed}, keepMounted ${kept}`, async () => {
      const host = document.createElement("div");
      document.body.append(host);
      const root = createRoot(host);
      const posts: string[] = [];
      root.render(<App posted={(d) => posts.push(d)} keyed={keyed} kept={kept} />);
      await sleep(600);
      const tab = (i: number) => host.querySelectorAll("[role=tab]")[i] as HTMLElement;
      // Visit B (already), go to A: B is the hidden, slow panel.
      tab(0).click();
      await sleep(600);
      // The record changes, and the user types into A every 50 ms: each restarts B's hidden render.
      setId(2);
      const t0 = performance.now();
      const attempts: string[] = [];
      for (let i = 1; i <= 8; i++) {
        await sleep(50);
        type("x".repeat(i));
        if (i === 2 || i === 8) {
          const before = posts.length;
          const at = Math.round(performance.now() - t0);
          (host.querySelector("button[type=submit]") as HTMLElement).click();
          const waited = performance.now();
          while (posts.length === before && performance.now() - waited < 3000) await sleep(5);
          attempts.push(
            `at ${at}ms: ${posts[posts.length - 1] ?? "(nothing)"} (+${Math.round(performance.now() - waited)}ms)`,
          );
        }
      }
      await sleep(800);
      (host.querySelector("button[type=submit]") as HTMLElement).click();
      await sleep(300);
      attempts.push(`settled: ${posts[posts.length - 1]}`);
      root.unmount();
      host.remove();
      expect(attempts.join("\n")).toEqual("see");
    });
  }
}
