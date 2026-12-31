// proto: the concealed reveal at a submission (`GATE_SHOW`), measured.
import {
  useEffect,
  useInsertionEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Button } from "./button/index.js";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const G = globalThis as { GATE_SHOW?: boolean };
afterEach(() => {
  G.GATE_SHOW = false;
});

let storeValue = "s1";
const listeners = new Set<() => void>();
const setStore = (v: string) => {
  storeValue = v;
  for (const l of listeners) l();
};
const useStore = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => storeValue,
  );
const log: string[] = [];
function FromStore() {
  const v = useStore();
  const ref = useRef<HTMLInputElement>(null);
  useInsertionEffect(() => {
    log.push("insertion");
    return () => void log.push("insertion-off");
  }, []);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.focus();
    log.push(`layout(visible=${el.checkVisibility()},focused=${document.activeElement === el})`);
    return () => void log.push("layout-off");
  }, []);
  useEffect(() => {
    log.push(`effect(visible=${ref.current!.checkVisibility()})`);
    return () => void log.push("effect-off");
  }, []);
  return <input ref={ref} name="store" value={v} onChange={() => {}} />;
}
function Saving({ timer }: { timer: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      data-testid="go"
      onClick={() =>
        timer ? setTimeout(() => start(() => sleep(1500)), 150) : start(() => sleep(1500))
      }
    >
      {String(pending)}
    </button>
  );
}
const stable = <FromStore />;
function App({
  posted,
  above,
  extra,
  transition,
}: {
  posted: (d: string) => void;
  above: boolean;
  extra?: ReactNode;
  transition?: boolean;
}) {
  // `above`: something above the Tabs reads the store too, so the Panel renders again.
  const fromAbove = above ? useStore() : "";
  const t = transition ? { transition: "fade" } : {};
  return (
    <form
      data-above={fromAbove}
      onSubmit={(e) => {
        e.preventDefault();
        posted(new URLSearchParams(new FormData(e.currentTarget) as never).toString());
      }}
    >
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" {...t}>
          {above ? <FromStore /> : stable}
          <input name="free" data-testid="free" defaultValue="" />
          {extra}
        </Tabs.Panel>
        <Tabs.Panel value="b" {...t}>
          <input name="b" defaultValue="b" />
        </Tabs.Panel>
      </Tabs.Root>
      <button type="submit">Save</button>
    </form>
  );
}
async function mount(props: { above: boolean; extra?: ReactNode; transition?: boolean }) {
  storeValue = "s1";
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const posts: string[] = [];
  root.render(<App posted={(d) => posts.push(d)} {...props} />);
  await sleep(300);
  const tab = (i: number) => host.querySelectorAll("[role=tab]")[i] as HTMLElement;
  const press = async (limit = 3000) => {
    const before = posts.length;
    const from = performance.now();
    (host.querySelector("button[type=submit]") as HTMLElement).click();
    while (posts.length === before && performance.now() - from < limit) await sleep(5);
    return `${posts.length > before ? posts[posts.length - 1] : "(nothing)"} +${Math.round(performance.now() - from)}ms`;
  };
  return { host, tab, press, done: () => (root.unmount(), host.remove()) };
}

it("show 1: is it needed when something above the panel reads the store too?", async () => {
  const out: Record<string, string> = {};
  for (const above of [false, true]) {
    for (const show of [false, true]) {
      G.GATE_SHOW = show;
      const t = await mount({ above });
      t.tab(1).click();
      await sleep(300);
      setStore("s2");
      out[`above=${above} show=${show}`] = await t.press();
      t.done();
    }
  }
  expect(out).toEqual("see");
});

it("show 2 and 4: effects, visibility, focus, a view transition, typed text", async () => {
  G.GATE_SHOW = true;
  const calls: number[] = [];
  const original = document.startViewTransition?.bind(document);
  if (original)
    document.startViewTransition = ((cb: never) => (calls.push(1), original(cb))) as never;
  const t = await mount({ above: false, transition: true });
  await userEvent.fill(t.host.querySelector("[data-testid=free]") as HTMLElement, "typed");
  t.tab(1).click();
  await sleep(400);
  const focusBefore = document.activeElement?.tagName;
  log.length = 0;
  calls.length = 0;
  setStore("s2");
  let seen = false;
  const watch = setInterval(() => {
    if ((t.host.querySelector("input[name=store]") as HTMLElement).checkVisibility()) seen = true;
  }, 1);
  const posted = await t.press();
  await sleep(200);
  clearInterval(watch);
  const during = {
    log: log.join(" "),
    seen,
    viewTransitions: calls.length,
    focusAfter: document.activeElement?.tagName,
    focusBefore,
  };
  t.tab(0).click();
  await sleep(400);
  const typedBack = (t.host.querySelector("[data-testid=free]") as HTMLInputElement).value;
  if (original) document.startViewTransition = original;
  t.done();
  expect({ posted, during, typedBack }).toEqual("see");
});

it("show 3: an app transition pending in the panel", async () => {
  const out: Record<string, string> = {};
  for (const timer of [false, true]) {
    for (const show of [false, true]) {
      G.GATE_SHOW = show;
      const t = await mount({ above: false, extra: <Saving timer={timer} /> });
      (t.host.querySelector("[data-testid=go]") as HTMLElement).click();
      await sleep(50);
      t.tab(1).click();
      await sleep(300);
      setStore("s2");
      out[`${timer ? "started while hidden" : "started while visible"} show=${show}`] =
        await t.press();
      t.done();
      await sleep(1500);
    }
  }
  expect(out).toEqual("see");
});

it("show 3b: a library Button's action pending in the panel", async () => {
  const out: Record<string, string> = {};
  for (const show of [false, true]) {
    G.GATE_SHOW = show;
    const t = await mount({
      above: false,
      extra: (
        <Button data-testid="go" action={async () => sleep(1500)}>
          save
        </Button>
      ),
    });
    (t.host.querySelector("[data-testid=go]") as HTMLElement).click();
    await sleep(50);
    t.tab(1).click();
    await sleep(300);
    setStore("s2");
    out[`library Button, started while visible show=${show}`] = await t.press();
    t.done();
    await sleep(1500);
  }
  expect(out).toEqual("see");
});
