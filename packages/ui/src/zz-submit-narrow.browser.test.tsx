// proto `GATE_NARROW`: the concealed reveal only for the panels that have a control of the form
// (or no element yet), found in two steps.
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const G = globalThis as { GATE_SHOW?: boolean; GATE_NARROW?: boolean };
afterEach(() => {
  G.GATE_SHOW = false;
  G.GATE_NARROW = false;
});

let storeValue = "s1";
const listeners = new Set<() => void>();
const setStore = (v: string) => {
  storeValue = v;
  for (const l of listeners) l();
};
const effects: string[] = [];
function StoreInput({ name }: { name: string }) {
  const v = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => storeValue,
  );
  useLayoutEffect(() => void effects.push(name), [name]);
  return <input name={name} value={v} onChange={() => {}} />;
}
function Plain({ name }: { name: string }) {
  const v = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => storeValue,
  );
  useLayoutEffect(() => void effects.push(name), [name]);
  return <p data-name={name}>{v}</p>;
}
let showLate: (v: boolean) => void = () => {};
function Late() {
  const [on, set] = useState(false);
  showLate = set;
  return on ? <StoreInput name="late" /> : <p>nothing yet</p>;
}
const stable = {
  a: <StoreInput name="a" />,
  b: <input name="b" defaultValue="b" />,
  c: <Plain name="c" />,
  d: <Late />,
};
function App({
  posted,
  keep,
  outside,
}: {
  posted: (d: string) => void;
  keep?: boolean;
  outside?: ReactNode;
}) {
  return (
    <>
      <form
        id="f"
        onSubmit={(e) => {
          e.preventDefault();
          posted(new URLSearchParams(new FormData(e.currentTarget) as never).toString());
        }}
      >
        <Tabs.Root defaultValue="b">
          <Tabs.List aria-label="t">
            {["a", "b", "c", "d"].map((v) => (
              <Tabs.Tab key={v} value={v}>
                {v}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {(["a", "b", "c", "d"] as const).map((v) => (
            <Tabs.Panel key={v} value={v} keepMounted={keep ? true : undefined}>
              {stable[v]}
            </Tabs.Panel>
          ))}
        </Tabs.Root>
        <button type="submit">Save</button>
      </form>
      {outside}
    </>
  );
}
async function mount(keep: boolean, visit: boolean) {
  storeValue = "s1";
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const posts: string[] = [];
  flushSync(() => root.render(<App posted={(d) => posts.push(d)} keep={keep} />));
  const tab = (i: number) => host.querySelectorAll("[role=tab]")[i] as HTMLElement;
  if (visit) {
    for (const i of [0, 2, 3, 1]) {
      tab(i).click();
      await sleep(150);
    }
  }
  const press = async (real: boolean, limit = 3000) => {
    const before = posts.length;
    const from = performance.now();
    const save = host.querySelector("button[type=submit]") as HTMLElement;
    if (real) await userEvent.click(save);
    else save.click();
    while (posts.length === before && performance.now() - from < limit) await sleep(5);
    return `${posts.length > before ? posts[posts.length - 1] : "(nothing)"} +${Math.round(performance.now() - from)}ms`;
  };
  return { host, tab, press, done: () => (root.unmount(), host.remove()) };
}

it("narrow 1: visited panels; only those with a control are revealed", async () => {
  const out: Record<string, unknown> = {};
  for (const mode of ["A alone", "reveal all", "narrow"]) {
    G.GATE_SHOW = mode !== "A alone";
    G.GATE_NARROW = mode === "narrow";
    const t = await mount(false, true);
    setStore("s2");
    effects.length = 0;
    const posted = await t.press(true);
    out[mode] = { posted, effectsRun: effects.join(",") };
    t.done();
  }
  expect(out).toEqual("see");
});

it("narrow 2: keepMounted, pressed before the hidden panels have rendered at all", async () => {
  const out: Record<string, unknown> = {};
  for (const mode of ["A alone", "reveal all", "narrow"]) {
    G.GATE_SHOW = mode !== "A alone";
    G.GATE_NARROW = mode === "narrow";
    effects.length = 0;
    const t = await mount(true, false);
    const inDom = t.host.querySelectorAll("[role=tabpanel]").length;
    setStore("s2");
    const posted = await t.press(false);
    out[mode] = { panelsInDomAtPress: inDom, posted, effectsRun: effects.join(",") };
    t.done();
  }
  expect(out).toEqual("see");
});

it("narrow 3: a control that only the held render brings into a panel", async () => {
  const out: Record<string, unknown> = {};
  for (const mode of ["A alone", "reveal all", "narrow"]) {
    G.GATE_SHOW = mode !== "A alone";
    G.GATE_NARROW = mode === "narrow";
    const t = await mount(false, true);
    setStore("s2");
    effects.length = 0;
    // An update inside the hidden panel d, not committed at the press.
    showLate(true);
    const posted = await t.press(false);
    out[mode] = { posted, effectsRun: effects.join(",") };
    t.done();
  }
  expect(out).toEqual("see");
});
