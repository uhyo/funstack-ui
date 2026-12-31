// proto: kept panels hidden by the `hidden` attribute when a form surrounds the Tabs
// (`FORM_MODE`), against the held submission of design 5.9 (`FORM_MODE = false`).
import {
  Suspense,
  use,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { Form } from "./form/index.js";
import { Popover } from "./popover/index.js";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const G = globalThis as { FORM_MODE?: boolean };
afterEach(() => {
  G.FORM_MODE = undefined;
});
const block = (ms: number) => {
  const until = performance.now() + ms;
  while (performance.now() < until);
};
function Slow({ ms, children }: { ms: number; children?: ReactNode }) {
  block(ms);
  return children;
}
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
function StoreInput() {
  return <input name="store" value={useStore()} onChange={() => {}} />;
}
const formData = (form: HTMLElement | null) =>
  form === null
    ? "(no form in the document)"
    : new URLSearchParams(new FormData(form as HTMLFormElement) as never).toString();
const MODES = [
  ["held submission (5.9)", false],
  ["hidden attribute", true],
] as const;

interface Api {
  setId: (id: number) => void;
  setGone: (gone: boolean) => void;
  setKey: (key: number) => void;
}
function mount(
  render: (api: Api & { id: number; posted: (d: string) => void }) => ReactNode,
  fallback?: boolean,
) {
  storeValue = "s1";
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const posts: string[] = [];
  const errors: string[] = [];
  const onError = (e: ErrorEvent) => errors.push(String(e.message));
  window.addEventListener("error", onError);
  const onRejection = (e: PromiseRejectionEvent) => {
    errors.push(String((e.reason as Error)?.message ?? e.reason));
    e.preventDefault();
  };
  window.addEventListener("unhandledrejection", onRejection);
  const api = {} as Api;
  function App() {
    const [id, setId] = useState(1);
    const [gone, setGone] = useState(false);
    const [key, setKey] = useState(0);
    Object.assign(api, { setId, setGone, setKey });
    if (gone) return <p>gone</p>;
    const body = <div key={key}>{render({ ...api, id, posted: (d) => posts.push(d) })}</div>;
    return fallback ? (
      <Suspense fallback={<p data-testid="fallback">loading</p>}>{body}</Suspense>
    ) : (
      body
    );
  }
  root.render(<App />);
  const tab = (i: number) => host.querySelectorAll("[role=tab]")[i] as HTMLElement;
  const q = (id: string) => host.querySelector(`[data-testid=${id}]`) as HTMLElement;
  const save = async (limit = 3000) => {
    const before = posts.length;
    const from = performance.now();
    q("save").click();
    while (posts.length === before && performance.now() - from < limit) await sleep(5);
    return `${posts.length > before ? posts[posts.length - 1] : "(nothing)"} +${Math.round(performance.now() - from)}ms`;
  };
  const waitPost = async (n: number, limit = 3000) => {
    const from = performance.now();
    while (posts.length < n && performance.now() - from < limit) await sleep(5);
    return `${posts.length >= n ? posts[n - 1] : "(nothing)"} +${Math.round(performance.now() - from)}ms`;
  };
  return {
    host,
    api,
    tab,
    q,
    posts,
    errors,
    save,
    waitPost,
    done: () => (root.unmount(), host.remove(), window.removeEventListener("error", onError)),
    /** After the actions of the test have ended. */
    off: () => window.removeEventListener("unhandledrejection", onRejection),
  };
}
const native = (posted: (d: string) => void, children: ReactNode) => (
  <form
    data-testid="form"
    onSubmit={(e) => {
      e.preventDefault();
      posted(new URLSearchParams(new FormData(e.currentTarget) as never).toString());
    }}
  >
    {children}
    <button type="submit" data-testid="save">
      Save
    </button>
    <button type="reset" data-testid="reset">
      Reset
    </button>
  </form>
);
const tabs = (a: ReactNode, keep?: boolean, extra?: ReactNode) => (
  <Tabs.Root defaultValue="b">
    <Tabs.List aria-label="t">
      <Tabs.Tab value="a">A</Tabs.Tab>
      <Tabs.Tab value="b">B</Tabs.Tab>
    </Tabs.List>
    <Tabs.Panel value="a" keepMounted={keep ? true : undefined} data-testid="panel-a">
      {a}
    </Tabs.Panel>
    <Tabs.Panel value="b">
      <input name="b" defaultValue="b" data-testid="b" />
      {extra}
    </Tabs.Panel>
  </Tabs.Root>
);
/** Visits tab A and comes back to B. */
async function visit(t: ReturnType<typeof mount>) {
  await sleep(200);
  t.tab(0).click();
  await sleep(300);
  t.tab(1).click();
  await sleep(300);
}

it("a1: the reviewer's cases", async () => {
  const out: Record<string, unknown> = {};
  for (const [name, mode] of MODES) {
    G.FORM_MODE = mode;
    const row: Record<string, unknown> = {};
    // 1. `<fieldset disabled={pending}>` in a Form.Root.
    {
      const t = mount(({ posted }) => (
        <Form.Root
          autoReset={false}
          action={(d: FormData) => void posted(new URLSearchParams(d as never).toString())}
        >
          {(s) => (
            <fieldset disabled={s.pending}>
              {tabs(<input name="a" defaultValue="a" />)}
              <button type="submit" data-testid="save">
                Save
              </button>
            </fieldset>
          )}
        </Form.Root>
      ));
      await visit(t);
      row["fieldset disabled={pending}"] = await t.save(1500);
      t.done();
    }
    // 2. Something on the page updates every 60 ms; the hidden panel takes 100 ms.
    {
      function Clock() {
        const [, set] = useState(0);
        useEffect(() => {
          const timer = setInterval(() => set((n) => n + 1), 60);
          return () => clearInterval(timer);
        }, []);
        return null;
      }
      const t = mount(({ posted, id }) => (
        <>
          <Clock />
          {native(posted, <ClockPage id={id} />)}
        </>
      ));
      await visit(t);
      row["a clock every 60 ms, a 100 ms panel"] = await t.save(3000);
      t.done();
    }
    // 3. `requestSubmit(); setOpen(false)`.
    {
      const t = mount(({ posted }) => native(posted, tabs(<input name="a" defaultValue="a" />)));
      await visit(t);
      (t.q("form") as HTMLFormElement).requestSubmit();
      t.api.setGone(true);
      row["requestSubmit(); setOpen(false)"] = await t.waitPost(1, 1000);
      t.done();
    }
    // 4. `requestSubmit(); setId(next)`.
    {
      const t = mount(({ posted, id }) =>
        native(
          posted,
          <>
            <input name="id" value={id} onChange={() => {}} />
            {tabs(<input name="a" value={`a${id}`} onChange={() => {}} />)}
          </>,
        ),
      );
      await visit(t);
      (t.q("form") as HTMLFormElement).requestSubmit();
      t.api.setId(2);
      row["requestSubmit(); setId(2)"] = await t.waitPost(1, 1000);
      t.done();
    }
    out[name] = row;
  }
  expect(out).toEqual("see");
}, 150_000);
function ClockPage({ id }: { id: number }) {
  const [, set] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => set((n) => n + 1), 60);
    return () => clearInterval(timer);
  }, []);
  return tabs(
    <Slow ms={100}>
      <input name="a" value={`a${id}`} onChange={() => {}} />
    </Slow>,
  );
}

it("a2: record change while typing, a store, reset, key, first load", async () => {
  const out: Record<string, unknown> = {};
  for (const [name, mode] of MODES) {
    G.FORM_MODE = mode;
    const row: Record<string, unknown> = {};
    {
      // The record changes, and the user types every 50 ms; the hidden panel takes 80 ms.
      function Typed() {
        const [text, setText] = useState("");
        useEffect(() => {
          const timer = setInterval(() => setText((x) => x + "x"), 50);
          return () => clearInterval(timer);
        }, []);
        return <input name="typed" value={text.slice(0, 1)} onChange={() => {}} />;
      }
      function Page({ id }: { id: number }) {
        const [, tick] = useState(0);
        useEffect(() => {
          const timer = setInterval(() => tick((n) => n + 1), 50);
          return () => clearInterval(timer);
        }, []);
        return (
          <>
            <input name="id" value={id} onChange={() => {}} />
            {tabs(
              <Slow ms={80}>
                <input name="a" value={`a${id}`} onChange={() => {}} />
              </Slow>,
            )}
          </>
        );
      }
      const t = mount(({ posted, id }) =>
        native(
          posted,
          <>
            <Typed />
            <Page id={id} />
          </>,
        ),
      );
      await visit(t);
      flushSync(() => t.api.setId(2));
      row["record change while typing"] = await t.save(2500);
      t.done();
    }
    {
      const t = mount(({ posted }) => native(posted, tabs(<StoreInput />)));
      await visit(t);
      setStore("s2");
      const sameTask = formData(t.q("form"));
      await sleep(0);
      row["a store value"] =
        `read in the same task: ${sameTask}; Save a task later: ${await t.save()}`;
      t.done();
    }
    {
      const t = mount(({ posted }) =>
        native(posted, tabs(<input name="a" defaultValue="a" data-testid="a" />)),
      );
      await visit(t);
      (t.q("a") as HTMLInputElement).value = "changed";
      t.q("reset").click();
      await Promise.resolve();
      const atOnce = formData(t.q("form"));
      row["reset"] = `in a microtask: ${atOnce}; Save: ${await t.save()}`;
      t.done();
    }
    {
      const t = mount(({ posted }) =>
        native(posted, tabs(<input name="a" required defaultValue="a" />, true)),
      );
      await sleep(300);
      flushSync(() => t.api.setKey(1));
      const atOnce = formData(t.q("form"));
      row["a key change, keepMounted"] = `in the same task: ${atOnce}; Save: ${await t.save()}`;
      t.done();
    }
    {
      const t = mount(({ posted }) =>
        native(posted, tabs(<input name="a" required defaultValue="a" />, true)),
      );
      // The task of the first commit, read as soon as the form is there.
      while (t.q("form") === null)
        await new Promise<void>((r) => queueMicrotask(r)).then(() => sleep(0));
      const atFirstFrame = formData(t.q("form"));
      row["first load, keepMounted"] =
        `with the first commit: ${atFirstFrame}; Save: ${await t.save()}`;
      t.done();
    }
    {
      // A stale invalid value: the name is empty in the hidden panel, the page says Ann.
      const t = mount(({ posted, id }) =>
        native(
          posted,
          tabs(
            <>
              {Array.from({ length: 8 }, (_, i) => (
                <Slow key={i} ms={50} />
              ))}
              <input name="a" required value={id === 1 ? "" : "Ann"} onChange={() => {}} />
            </>,
          ),
        ),
      );
      await visit(t);
      t.tab(0).click();
      await sleep(900);
      t.tab(1).click();
      await sleep(900);
      const before = formData(t.q("form"));
      flushSync(() => t.api.setId(2));
      const posted = `before: ${before}; Save: ${await t.save(2000)}`;
      row["a stale invalid value"] =
        `${posted}, tab ${t.host.querySelector("[role=tab][aria-selected=true]")?.textContent}`;
      t.done();
    }
    out[name] = row;
  }
  expect(out).toEqual("see");
}, 150_000);

function Saving() {
  const [pending, start] = useTransition();
  return (
    <button type="button" data-testid="go" onClick={() => start(() => sleep(1500))}>
      {String(pending)}
    </button>
  );
}
const never = new Promise<never>(() => {});
const cache = new Map<number, Promise<string>>();
function Loads({ id }: { id: number }) {
  if (!cache.has(id))
    cache.set(id, id === 1 ? Promise.resolve("one") : sleep(1000).then(() => "two"));
  return <input name="loaded" value={use(cache.get(id)!)} onChange={() => {}} />;
}
it("a3 and c: #344, #331, loading content, popups", async () => {
  const out: Record<string, unknown> = {};
  for (const [name, mode] of MODES) {
    G.FORM_MODE = mode;
    const row: Record<string, unknown> = {};
    for (const hidden of [false, true]) {
      // #344: an app transition pending in panel A; how long until A is shown again?
      const t = mount(({ posted }) => native(posted, tabs(<Saving />)));
      await visit(t);
      t.tab(0).click();
      await sleep(300);
      if (!hidden) t.q("go").click();
      await sleep(50);
      t.tab(1).click();
      await sleep(200);
      if (hidden) t.q("go").click();
      await sleep(100);
      const from = performance.now();
      t.tab(0).click();
      while (!t.q("go").checkVisibility() && performance.now() - from < 2500) await sleep(5);
      row[`#344: back to the tab, action started while ${hidden ? "hidden" : "visible"}`] =
        `+${Math.round(performance.now() - from)}ms`;
      await sleep(1700);
      t.done();
      t.off();
    }
    {
      // #331: the page is left while an action in the hidden panel is pending.
      const t = mount(({ posted }) => native(posted, tabs(<Saving />)));
      await visit(t);
      t.q("go").click();
      await sleep(100);
      t.api.setGone(true);
      await sleep(1800);
      row["#331: the page left during the save"] = t.errors.length === 0 ? "no error" : t.errors;
      t.done();
      t.off();
    }
    {
      // The hidden panel loads something for the new record; a boundary around the form.
      cache.clear();
      const t = mount(({ posted, id }) => native(posted, tabs(<Loads id={id} />)), true);
      await visit(t);
      t.api.setId(2);
      await sleep(300);
      const covered = t.host.querySelector("[data-testid=fallback]") !== null;
      const visible = t.q("b")?.checkVisibility() ?? false;
      row["a hidden panel loads for the new record"] =
        `app fallback shown: ${covered}, page visible: ${visible}`;
      t.done();
      await sleep(1000);
    }
    {
      // A Popover open in state in panel A, then tab B.
      const t = mount(({ posted }) =>
        native(
          posted,
          tabs(
            <Popover.Root defaultOpen>
              <Popover.Trigger>in</Popover.Trigger>
              <Popover.Popup data-testid="in">
                <Popover.Title>in</Popover.Title>
              </Popover.Popup>
            </Popover.Root>,
          ),
        ),
      );
      await sleep(200);
      t.tab(0).click();
      await sleep(300);
      const open1 = t.q("in").matches(":popover-open");
      t.tab(1).click();
      await sleep(300);
      const open2 = t.q("in").matches(":popover-open");
      const seen2 = t.q("in").checkVisibility();
      t.tab(0).click();
      await sleep(300);
      row["a Popover open in state"] =
        `open in its tab: ${open1}; in the other tab: open ${open2}, visible ${seen2}; back: ${t.q("in").matches(":popover-open")}`;
      t.done();
    }
    out[name] = row;
  }
  void never;
  expect(out).toEqual("see");
}, 150_000);

it("c1: render cost while typing, 1 to 4 visited panels of 30 ms", async () => {
  const out: Record<string, unknown> = {};
  for (const [name, mode] of MODES) {
    G.FORM_MODE = mode;
    const row: Record<string, string> = {};
    for (const n of [1, 2, 3, 4]) {
      let committed = 0;
      function Page() {
        const [text, setText] = useState("");
        useLayoutEffect(() => {
          committed = performance.now();
        });
        return (
          <form>
            <input data-testid="typed" value={text} onChange={(e) => setText(e.target.value)} />
            <Tabs.Root defaultValue="p0">
              <Tabs.List aria-label="t">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Tabs.Tab key={i} value={`p${i}`}>{`p${i}`}</Tabs.Tab>
                ))}
              </Tabs.List>
              {[0, 1, 2, 3, 4].map((i) => (
                <Tabs.Panel key={i} value={`p${i}`}>
                  {i === 0 ? (
                    <p>light {text}</p>
                  ) : (
                    <Slow ms={30}>
                      <input name={`f${i}`} defaultValue={text} />
                    </Slow>
                  )}
                </Tabs.Panel>
              ))}
            </Tabs.Root>
          </form>
        );
      }
      const host = document.createElement("div");
      document.body.append(host);
      const root = createRoot(host);
      root.render(<Page />);
      await sleep(200);
      const tab = (i: number) => host.querySelectorAll("[role=tab]")[i] as HTMLElement;
      for (let i = 1; i <= n; i++) {
        tab(i).click();
        await sleep(250);
      }
      tab(0).click();
      await sleep(400);
      const input = host.querySelector("[data-testid=typed]") as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      const times: number[] = [];
      for (let k = 0; k < 8; k++) {
        const from = performance.now();
        setter.call(input, "x".repeat(k + 1));
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise<void>((r) => requestAnimationFrame(() => r()));
        times.push(committed - from);
        await sleep(300);
      }
      times.sort((a, b) => a - b);
      row[`${n} visited heavy panel${n > 1 ? "s" : ""}`] =
        `keystroke to commit: median ${Math.round(times[4]!)} ms, max ${Math.round(times[7]!)} ms`;
      root.unmount();
      host.remove();
    }
    out[name] = row;
  }
  expect(out).toEqual("see");
}, 150_000);
