// proto: `keepMounted` fields that are not there yet: first load, a keyed form, a reset.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const records: Record<number, { a: string; b: string }> = {
  1: { a: "a1", b: "b1" },
  2: { a: "a2", b: "b2" },
  3: { a: "a3", b: "" },
};
function Slow({ ms }: { ms: number }) {
  const end = performance.now() + ms;
  while (performance.now() < end);
  return null;
}
let setId: (id: number) => void = () => {};
function App({ posted, nested }: { posted: (d: string) => void; nested: boolean }) {
  const [id, setIdState] = useState(1);
  setId = setIdState;
  const b = (
    <>
      <input name="b" data-testid="b" defaultValue={records[id]!.b} required />
      {Array.from({ length: 10 }, (_, i) => (
        <Slow key={i} ms={20} />
      ))}
    </>
  );
  return (
    <form
      key={id}
      onSubmit={(e) => {
        e.preventDefault();
        posted(new URLSearchParams(new FormData(e.currentTarget) as never).toString());
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" keepMounted>
          <input name="a" defaultValue={records[id]!.a} />
        </Tabs.Panel>
        <Tabs.Panel value="b" keepMounted>
          {nested ? (
            <Tabs.Root defaultValue="x">
              <Tabs.List aria-label="inner">
                <Tabs.Tab value="x">X</Tabs.Tab>
                <Tabs.Tab value="y">Y</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="x" keepMounted>
                <input name="x" defaultValue="x" />
              </Tabs.Panel>
              <Tabs.Panel value="y" keepMounted>
                {b}
              </Tabs.Panel>
            </Tabs.Root>
          ) : (
            b
          )}
        </Tabs.Panel>
      </Tabs.Root>
      <button type="submit">Save</button>
    </form>
  );
}

for (const nested of [false, true]) {
  it(`gap2: keepMounted fields not there yet (nested ${nested})`, async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const posts: string[] = [];
    root.render(<App posted={(d) => posts.push(d)} nested={nested} />);
    const press = async (limit = 3000) => {
      const before = posts.length;
      const from = performance.now();
      (host.querySelector("button[type=submit]") as HTMLElement).click();
      while (posts.length === before && performance.now() - from < limit) await sleep(5);
      return `${posts.length > before ? posts[posts.length - 1] : "(nothing)"} +${Math.round(performance.now() - from)}ms`;
    };
    await sleep(20);
    const firstLoad = await press();
    await sleep(300);
    setId(2);
    await sleep(20);
    const keyed = await press();
    await sleep(300);
    host.querySelector("form")!.reset();
    await sleep(20);
    const afterReset = await press();
    await sleep(300);
    // Record 3 has an empty required field in the hidden panel.
    setId(3);
    await sleep(20);
    const invalid = await press(1500);
    const selected = [...host.querySelectorAll("[role=tab][aria-selected=true]")]
      .map((t) => t.textContent)
      .join("");
    const focus =
      document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName;
    root.unmount();
    host.remove();
    expect({ firstLoad, keyed, afterReset, invalid, selected, focus }).toEqual("see");
  });
}
