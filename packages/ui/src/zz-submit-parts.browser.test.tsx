// proto: library parts inside a panel that the concealed reveal (`GATE_SHOW`) renders visible.
import { useState } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { Field } from "./field/index.js";
import { Form } from "./form/index.js";
import { Popover } from "./popover/index.js";
import { Tabs } from "./tabs/index.js";
import { Toast, createToastManager } from "./toast/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const G = globalThis as { GATE_SHOW?: boolean; GATE_CONCEAL?: string };
afterEach(() => {
  G.GATE_SHOW = false;
  G.GATE_CONCEAL = undefined;
});

/** Counts `ariaNotify` calls on elements and the document. */
function spyNotify() {
  const said: string[] = [];
  const undo: (() => void)[] = [];
  for (const proto of [Element.prototype, Document.prototype] as object[]) {
    const p = proto as { ariaNotify?: (m: string, o?: unknown) => void };
    const original = p.ariaNotify;
    if (typeof original !== "function") continue;
    p.ariaNotify = function (this: unknown, m: string, o?: unknown) {
      said.push(m);
      return original.call(this, m, o);
    };
    undo.push(() => void (p.ariaNotify = original));
  }
  return { said, restore: () => undo.forEach((u) => u()) };
}

async function mount(a: ReactNode, outside?: ReactNode, form?: (c: ReactNode) => ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const posts: string[] = [];
  const body = (
    <>
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" className="panel">
          {a}
        </Tabs.Panel>
        <Tabs.Panel value="b" className="panel">
          <input name="b" defaultValue="b" />
        </Tabs.Panel>
      </Tabs.Root>
      {outside}
      <button type="submit" data-testid="save">
        Save
      </button>
    </>
  );
  root.render(
    form ? (
      form(body)
    ) : (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          posts.push(new URLSearchParams(new FormData(e.currentTarget) as never).toString());
        }}
      >
        {body}
      </form>
    ),
  );
  await sleep(300);
  const tab = (i: number) => host.querySelectorAll("[role=tab]")[i] as HTMLElement;
  const q = (s: string) => document.querySelector(s) as HTMLElement | null;
  return { host, tab, q, posts, done: () => (root.unmount(), host.remove()) };
}

it("parts 1: a Popover open in state inside the concealed panel", async () => {
  const out: Record<string, unknown> = {};
  for (const show of [false, true]) {
    G.GATE_SHOW = show;
    const events: string[] = [];
    const onToggle = (e: Event) => {
      const id = (e.target as HTMLElement).dataset.testid;
      if (id === "in-popup" || id === "out-popup")
        events.push(`${id === "in-popup" ? "in" : "out"}:${(e as ToggleEvent).newState}`);
    };
    document.addEventListener("toggle", onToggle, true);
    const t = await mount(
      <Popover.Root defaultOpen>
        <Popover.Trigger data-testid="in-trigger">in</Popover.Trigger>
        <Popover.Popup data-testid="in-popup">
          <Popover.Title>in</Popover.Title>
        </Popover.Popup>
      </Popover.Root>,
      <Popover.Root>
        <Popover.Trigger data-testid="out-trigger">out</Popover.Trigger>
        <Popover.Popup data-testid="out-popup">
          <Popover.Title>out</Popover.Title>
          <button type="submit" data-testid="save-in-popup">
            Save
          </button>
        </Popover.Popup>
      </Popover.Root>,
    );
    const atStart = events.join(" ");
    t.tab(1).click();
    await sleep(300);
    // A popover of the visible page is open, with a Save button inside.
    t.q("[data-testid=out-trigger]")!.click();
    await sleep(200);
    const before = events.join(" ").slice(atStart.length);
    events.length = 0;
    let inSeen = false;
    let inOpen = false;
    const watch = setInterval(() => {
      const p = t.q("[data-testid=in-popup]");
      if (p?.checkVisibility()) inSeen = true;
      if (p?.matches(":popover-open")) inOpen = true;
    }, 1);
    t.q("[data-testid=save-in-popup]")!.click();
    await sleep(500);
    clearInterval(watch);
    out[`show=${show}`] = {
      atStart,
      before,
      during: events.join(" "),
      inSeen,
      inOpen,
      outStillOpen: t.q("[data-testid=out-popup]")?.matches(":popover-open"),
      focus: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
      posts: t.posts.length,
    };
    document.removeEventListener("toggle", onToggle, true);
    t.done();
  }
  expect(out).toEqual("see");
});

it("parts 2: a Toast.Viewport inside the concealed panel", async () => {
  const out: Record<string, unknown> = {};
  for (const show of [false, true]) {
    G.GATE_SHOW = show;
    const manager = createToastManager();
    const spy = spyNotify();
    const t = await mount(
      <Toast.Viewport manager={manager} data-testid="viewport">
        {(state) =>
          state.toasts.map((x) => (
            <Toast.Root key={x.id} toast={x} data-testid="toast">
              <Toast.Title />
            </Toast.Root>
          ))
        }
      </Toast.Viewport>,
    );
    manager.add({ title: "saved", duration: 3000 });
    await sleep(300);
    const first = spy.said.length;
    const count = () => document.querySelectorAll("[data-testid=toast]").length;
    const shownAtAdd = count();
    t.tab(1).click();
    await sleep(300);
    const whileHidden = count();
    spy.said.length = 0;
    let seen = false;
    let open = false;
    let most = 0;
    const watch = setInterval(() => {
      const v = t.q("[data-testid=viewport]");
      if (v?.checkVisibility()) seen = true;
      if (v?.matches(":popover-open")) open = true;
      most = Math.max(most, count());
    }, 1);
    t.q("[data-testid=save]")!.click();
    await sleep(500);
    clearInterval(watch);
    const afterPress = count();
    // 1.5 s more hidden, then back: 3 s of wall time have passed since the toast was added.
    await sleep(1500);
    t.tab(0).click();
    await sleep(700);
    const back = count();
    const backVisible = t.q("[data-testid=toast]")?.checkVisibility() ?? false;
    await sleep(3200);
    out[`show=${show}`] = {
      saidAtAdd: first,
      shownAtAdd,
      whileHidden,
      mostDuringHold: most,
      saidDuring: spy.said.join("|"),
      seen,
      open,
      afterPress,
      back,
      backVisible,
      gone: count() === 0,
      saidInAll: spy.said.join("|"),
      posts: t.posts.length,
    };
    spy.restore();
    t.done();
  }
  expect(out).toEqual("see");
});

function ServerForm({ children, calls }: { children: ReactNode; calls: string[] }) {
  const [errors, setErrors] = useState<Record<string, string> | undefined>(undefined);
  return (
    <Form.Root
      data-testid="form"
      autoReset={false}
      errors={errors}
      action={async (data: FormData) => {
        calls.push(new URLSearchParams(data as never).toString());
        await sleep(100);
        setErrors(calls.length === 1 ? { email: "Already registered" } : undefined);
      }}
    >
      {children}
    </Form.Root>
  );
}

it("parts 3 and 4: a Field with a server error in the concealed panel; announcements", async () => {
  const out: Record<string, unknown> = {};
  for (const show of [false, true]) {
    G.GATE_SHOW = show;
    const calls: string[] = [];
    const spy = spyNotify();
    const t = await mount(
      <Field.Root name="email" data-testid="root">
        <Field.Label>Email</Field.Label>
        <Field.Control data-testid="email" defaultValue="a@example.com" />
        <Field.Error data-testid="error" />
      </Field.Root>,
      undefined,
      (c) => <ServerForm calls={calls}>{c}</ServerForm>,
    );
    t.q("[data-testid=save]")!.click();
    await sleep(600);
    const afterFirst = {
      error: t.q("[data-testid=error]")?.textContent,
      said: spy.said.join("|"),
      tab: t.host.querySelector("[role=tab][aria-selected=true]")?.textContent,
      focus: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
    };
    t.tab(1).click();
    await sleep(300);
    const hiddenError = t.q("[data-testid=error]")?.textContent;
    const hiddenInvalid = (t.q("[data-testid=email]") as HTMLInputElement).validity.valid;
    spy.said.length = 0;
    const from = performance.now();
    t.q("[data-testid=save]")!.click();
    let at = 0;
    while (calls.length < 2 && performance.now() - from < 3000) await sleep(5);
    at = Math.round(performance.now() - from);
    await sleep(500);
    out[`show=${show}`] = {
      afterFirst,
      hiddenError,
      hiddenValid: hiddenInvalid,
      secondPress: {
        calls: calls.length,
        at,
        said: spy.said.join("|"),
        tab: t.host.querySelector("[role=tab][aria-selected=true]")?.textContent,
        error: t.q("[data-testid=error]")?.textContent,
        focus:
          document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
      },
    };
    spy.restore();
    t.done();
  }
  expect(out).toEqual("see");
});

it("parts 5: author CSS that overrides `hidden`", async () => {
  const out: Record<string, unknown> = {};
  const css = document.createElement("style");
  css.textContent = ".panel { display: block }";
  document.head.append(css);
  for (const conceal of [undefined, "style"]) {
    for (const show of [false, true]) {
      G.GATE_SHOW = show;
      G.GATE_CONCEAL = conceal;
      const t = await mount(<input name="a" data-testid="a" defaultValue="a" />);
      t.tab(1).click();
      await sleep(300);
      const hiddenNormally = !t.q("[data-testid=a]")!.checkVisibility();
      let frames = 0;
      let seenFrames = 0;
      let on = true;
      const frame = () => {
        if (!on) return;
        frames += 1;
        if (t.q("[data-testid=a]")?.checkVisibility()) seenFrames += 1;
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      t.q("[data-testid=save]")!.click();
      await sleep(400);
      on = false;
      out[`conceal=${conceal ?? "hidden attribute"} show=${show}`] = {
        hiddenNormally,
        seenFrames,
        frames,
        posts: t.posts.join(","),
        hiddenAfter: !t.q("[data-testid=a]")!.checkVisibility(),
      };
      t.done();
    }
  }
  css.remove();
  expect(out).toEqual("see");
});
