// proto: a `keepMounted` panel that suspends on the server, with the plain rendering (`FORM_MODE`).
import { Suspense, use } from "react";
import { renderToReadableStream } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const G = globalThis as { FORM_MODE?: boolean };
afterEach(() => {
  G.FORM_MODE = undefined;
});
function Loads({ data }: { data: Promise<string> }) {
  return <input name="a" defaultValue={use(data)} />;
}
const tabs = (data: Promise<string>, inner: boolean) => (
  <Tabs.Root defaultValue="b">
    <Tabs.List aria-label="t">
      <Tabs.Tab value="a">A</Tabs.Tab>
      <Tabs.Tab value="b">B</Tabs.Tab>
    </Tabs.List>
    <Tabs.Panel value="a" keepMounted>
      {inner ? (
        <Suspense fallback={<p>panel fallback</p>}>
          <Loads data={data} />
        </Suspense>
      ) : (
        <Loads data={data} />
      )}
    </Tabs.Panel>
    <Tabs.Panel value="b" keepMounted>
      <p>visible tab</p>
    </Tabs.Panel>
  </Tabs.Root>
);

it("a keepMounted panel that suspends on the server", async () => {
  const out: Record<string, unknown> = {};
  for (const mode of [false, true]) {
    for (const shape of [
      "no boundary",
      "app boundary around the Tabs",
      "boundary inside the panel",
    ]) {
      G.FORM_MODE = mode;
      const data = sleep(400).then(() => "loaded");
      const from = performance.now();
      const stream = await renderToReadableStream(
        shape === "app boundary around the Tabs" ? (
          <Suspense fallback={<p>app fallback</p>}>{tabs(data, false)}</Suspense>
        ) : (
          tabs(data, shape === "boundary inside the panel")
        ),
      );
      const shellAt = Math.round(performance.now() - from);
      const reader = stream.getReader();
      const decoder = new TextDecoder();
      const first = decoder.decode((await reader.read()).value);
      const firstAt = Math.round(performance.now() - from);
      let rest = "";
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        rest += decoder.decode(chunk.value);
      }
      out[`${mode ? "plain" : "<Activity>"}: ${shape}`] =
        `shell after ${shellAt} ms; first chunk after ${firstAt} ms: visible tab ${first.includes("visible tab")}, app fallback ${first.includes("app fallback")}, panel fallback ${first.includes("panel fallback")}, field ${first.includes('name="a"')}; later: field ${rest.includes('name="a"')}`;
    }
  }
  expect(out).toEqual("see");
}, 60_000);
