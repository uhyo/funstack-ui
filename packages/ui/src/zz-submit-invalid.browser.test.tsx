// proto: the browser validates before `submit`: a hidden panel that is behind, whose OLD value
// is invalid, blocks the submission before the gate sees anything.
import { useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Field } from "./field/index.js";
import { Form } from "./form/index.js";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const block = (ms: number) => {
  const until = performance.now() + ms;
  while (performance.now() < until);
};
function Slow({ children }: { children: ReactNode }) {
  block(60);
  return children;
}
let setName: (v: string) => void = () => {};
function App({ kind, posts }: { kind: string; posts: string[] }) {
  const [name, set] = useState("");
  setName = set;
  const body = (
    <>
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a">
          {/* Ten slices of 60 ms: the hidden render yields between them. */}
          {Array.from({ length: 10 }, (_, i) => (
            <Slow key={i}>{null}</Slow>
          ))}
          <Slow>
            {kind === "Form.Root" ? (
              <Field.Root name="name" required>
                <Field.Label>Name</Field.Label>
                <Field.Control data-testid="name" value={name} onChange={() => {}} />
                <Field.Error data-testid="error" />
              </Field.Root>
            ) : (
              <input name="name" data-testid="name" required value={name} onChange={() => {}} />
            )}
          </Slow>
        </Tabs.Panel>
        <Tabs.Panel value="b">
          <input name="b" defaultValue="b" />
        </Tabs.Panel>
      </Tabs.Root>
      <button type="submit" data-testid="save">
        Save
      </button>
      <output data-testid="shown">{name}</output>
    </>
  );
  return kind === "Form.Root" ? (
    <Form.Root
      autoReset={false}
      action={(data: FormData) => void posts.push(new URLSearchParams(data as never).toString())}
    >
      {body}
    </Form.Root>
  ) : (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        posts.push(new URLSearchParams(new FormData(e.currentTarget) as never).toString());
      }}
    >
      {body}
    </form>
  );
}

it.each(["<form>", "Form.Root"])("%s: the old value of a hidden panel is invalid", async (kind) => {
  const out: Record<string, unknown> = {};
  for (const [wait, recheck] of [
    [false, false],
    [false, true],
    [true, true],
  ]) {
    (globalThis as { GATE_RECHECK?: boolean }).GATE_RECHECK = recheck;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const posts: string[] = [];
    root.render(<App kind={kind} posts={posts} />);
    await sleep(400);
    const q = (id: string) => host.querySelector(`[data-testid=${id}]`) as HTMLInputElement;
    (host.querySelectorAll("[role=tab]")[1] as HTMLElement).click();
    await sleep(400);
    // The visible page now shows the name; the hidden panel a renders it 150 ms later.
    // behind: the name changes as the pointer goes down on Save; the click follows at once.
    let atPress = {};
    const read = () => (atPress = { shown: q("shown").textContent, hiddenValue: q("name").value });
    if (wait) {
      flushSync(() => setName("Ann"));
      await sleep(1500);
    } else q("save").addEventListener("pointerdown", () => flushSync(() => setName("Ann")));
    q("save").addEventListener("click", read, true);
    const invalid: string[] = [];
    const onInvalid = (e: Event) => invalid.push((e.target as HTMLInputElement).value);
    host.addEventListener("invalid", onInvalid, true);
    const from = performance.now();
    await userEvent.click(q("save"));
    const steps: string[] = [];
    let last = "";
    while (performance.now() - from < 2500) {
      const now = `tab=${host.querySelector("[role=tab][aria-selected=true]")?.textContent} posts=${posts.length} error=${host.querySelector("[data-testid=error]")?.textContent ?? ""} focus=${document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName}`;
      if (now !== last) steps.push(`+${Math.round(performance.now() - from)}ms ${(last = now)}`);
      await sleep(5);
    }
    out[
      `${wait ? "panel caught up before the press" : "panel behind at the press"}, recheck=${recheck}`
    ] = {
      atPress,
      invalidEventsWithValue: invalid,
      steps,
      posts,
      valueAtEnd: q("name").value,
      validAtEnd: q("name").validity.valid,
    };
    host.removeEventListener("invalid", onInvalid, true);
    root.unmount();
    host.remove();
  }
  expect(out).toEqual("see");
});
