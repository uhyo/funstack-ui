// proto: the submit gate, case by case.
import { createContext, Suspense, use, useEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { Form } from "./form/index.js";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const text = (form: HTMLFormElement) => new URLSearchParams(new FormData(form) as never).toString();

function Slow({ ms }: { ms: number }) {
  const end = performance.now() + ms;
  while (performance.now() < end);
  return null;
}
// A store, a context and local state, each changed without the Panel rendering again.
const effects: string[] = [];
let storeValue = "s1";
const listeners = new Set<() => void>();
const setStore = (v: string) => {
  storeValue = v;
  for (const l of listeners) l();
};
function FromStore() {
  const v = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => storeValue,
  );
  useEffect(() => {
    effects.push("on");
    return () => void effects.push("off");
  }, []);
  return <input name="store" value={v} onChange={() => {}} />;
}
const Ctx = createContext("c1");
function FromContext() {
  return <input name="ctx" value={use(Ctx)} onChange={() => {}} />;
}
let setLocal: (v: string) => void = () => {};
function FromLocal() {
  const [v, setV] = useState("l1");
  setLocal = setV;
  return <input name="local" value={v} onChange={() => {}} />;
}
let setCtx: (v: string) => void = () => {};
function Provider({ children }: { children: ReactNode }) {
  const [v, setV] = useState("c1");
  setCtx = setV;
  return <Ctx value={v}>{children}</Ctx>;
}
let resolveData: (v: string) => void = () => {};
let data: Promise<string> | null = null;
let setLoad: (v: boolean) => void = () => {};
function Loads() {
  const [load, setL] = useState(false);
  setLoad = setL;
  if (!load) return <input name="loaded" value="old" onChange={() => {}} />;
  data ??= new Promise((r) => (resolveData = r));
  return <input name="loaded" value={use(data)} onChange={() => {}} />;
}

const hidden = (
  <>
    <FromStore />
    <FromContext />
    <FromLocal />
    <Slow ms={150} />
  </>
);
function Body({ extra, boundary }: { extra?: ReactNode; boundary?: boolean }) {
  return (
    <Provider>
      <Tabs.Root defaultValue="b">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" keepMounted>
          {hidden}
          {boundary ? <Suspense fallback={<i>loading</i>}>{extra}</Suspense> : extra}
        </Tabs.Panel>
        <Tabs.Panel value="b">
          <input name="b" defaultValue="b" />
        </Tabs.Panel>
      </Tabs.Root>
      <button type="submit">Save</button>
    </Provider>
  );
}

async function mount(node: (posted: (d: string) => void) => ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const posts: string[] = [];
  root.render(node((d) => posts.push(d)));
  await sleep(500);
  const save = host.querySelector("button[type=submit]") as HTMLElement;
  const press = async (limit = 3000) => {
    const before = posts.length;
    const from = performance.now();
    save.click();
    while (posts.length === before && performance.now() - from < limit) await sleep(5);
    return `${posts.length > before ? posts[posts.length - 1] : "(nothing)"} +${Math.round(performance.now() - from)}ms`;
  };
  return { host, posts, press, done: () => (root.unmount(), host.remove()) };
}
const native = (body: ReactNode) => (posted: (d: string) => void) => (
  <form
    onSubmit={(e) => {
      e.preventDefault();
      posted(text(e.currentTarget));
    }}
  >
    {body}
  </form>
);

for (const show of [false, true])
  it(`gate: store, context and local state changed in a hidden panel, native form (show ${show})`, async () => {
    (globalThis as { GATE_SHOW?: boolean }).GATE_SHOW = show;
    effects.length = 0;
    storeValue = "s1";
    const t = await mount(native(<Body />));
    const upToDate = await t.press();
    setStore("s2");
    setCtx("c2");
    setLocal("l2");
    const changed = await t.press();
    // Two presses at once: one submission.
    const before = t.posts.length;
    setStore("s3");
    (t.host.querySelector("button[type=submit]") as HTMLElement).click();
    (t.host.querySelector("button[type=submit]") as HTMLElement).click();
    const pendingShown = t.host.querySelector("[data-pending]") !== null;
    await sleep(600);
    const twice = `${t.posts.length - before} post: ${t.posts[t.posts.length - 1]}`;
    const pendingAfter = t.host.querySelector("[data-pending]") !== null;
    t.done();
    (globalThis as { GATE_SHOW?: boolean }).GATE_SHOW = false;
    expect({
      upToDate,
      changed,
      twice,
      pendingShown,
      pendingAfter,
      effects: effects.join(" "),
    }).toEqual("see");
  });

it("gate: a React form action and Form.Root", async () => {
  storeValue = "s1";
  const a = await mount((posted) => (
    <form action={(d: FormData) => posted(new URLSearchParams(d as never).toString())}>
      <Body />
    </form>
  ));
  setStore("s2");
  const reactAction = await a.press();
  a.done();
  storeValue = "s1";
  const f = await mount((posted) => (
    <Form.Root action={(d: FormData) => posted(new URLSearchParams(d as never).toString())}>
      <Body />
    </Form.Root>
  ));
  setStore("s2");
  const formRoot = await f.press();
  f.done();
  expect({ reactAction, formRoot }).toEqual("see");
});

for (const boundary of [false, true])
  it(`gate: hidden content that suspends (boundary ${boundary})`, async () => {
    {
      storeValue = "s1";
      data = null;
      const t = await mount(native(<Body extra={<Loads />} boundary={boundary} />));
      setLoad(true);
      setStore("s2");
      const whileLoading = await t.press(1500);
      const pending = t.host.querySelector("[data-pending]") !== null;
      resolveData("new");
      await sleep(600);
      const after = t.posts[t.posts.length - 1] ?? "(nothing)";
      const again = await t.press();
      t.done();
      expect({ boundary, whileLoading, pending, after, again }).toEqual(`see ${boundary}`);
    }
  });
