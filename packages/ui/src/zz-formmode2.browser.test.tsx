// proto: the plain hiding of kept panels (`FORM_MODE`): server HTML and hydration, a Dialog, a
// portal, a Panel's `transition`, a Toast.Viewport.
import { useLayoutEffect } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { Dialog } from "./dialog/index.js";
import { Form } from "./form/index.js";
import { Tabs } from "./tabs/index.js";
import { Toast, createToastManager } from "./toast/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const G = globalThis as { FORM_MODE?: boolean };
afterEach(() => {
  G.FORM_MODE = undefined;
});
const effects: string[] = [];
function Probe({ name }: { name: string }) {
  useLayoutEffect(() => {
    effects.push(`${name} on`);
    return () => void effects.push(`${name} off`);
  }, [name]);
  return <input name={name} defaultValue={name} />;
}
const tabs = (transition?: boolean) => (
  <Tabs.Root defaultValue="b">
    <Tabs.List aria-label="t">
      <Tabs.Tab value="a">A</Tabs.Tab>
      <Tabs.Tab value="b">B</Tabs.Tab>
    </Tabs.List>
    <Tabs.Panel
      value="a"
      keepMounted
      data-testid="panel-a"
      {...(transition ? { transition: "fade" } : {})}
    >
      <Probe name="a" />
    </Tabs.Panel>
    <Tabs.Panel value="b" keepMounted {...(transition ? { transition: "fade" } : {})}>
      <input name="b" defaultValue="b" />
    </Tabs.Panel>
  </Tabs.Root>
);
const data = (root: ParentNode) => {
  const form = root.querySelector("form");
  return form === null ? "(no form)" : new URLSearchParams(new FormData(form) as never).toString();
};
const shapes: Record<string, ReactNode> = {
  "native <form>": <form>{tabs()}</form>,
  "Form.Root": <Form.Root action={() => {}}>{tabs()}</Form.Root>,
  "no form": <div>{tabs()}</div>,
};

it("b: server HTML and hydration", async () => {
  G.FORM_MODE = true;
  const out: Record<string, unknown> = {};
  for (const [name, app] of Object.entries(shapes)) {
    const html = renderToString(app);
    const host = document.createElement("div");
    document.body.append(host);
    host.innerHTML = html;
    const inHtml = /name="a"/.test(html);
    const panel = host.querySelector("[data-testid=panel-a]");
    const before = data(host);
    const errors: string[] = [];
    effects.length = 0;
    const root = hydrateRoot(host, app, { onRecoverableError: (e) => errors.push(String(e)) });
    // As soon as the Tabs is interactive.
    while (!effects.includes("a on") && effects.length === 0) {
      if (host.querySelector("[role=tab]")?.getAttribute("tabindex") !== null) break;
      await sleep(0);
    }
    const atHydration = data(host);
    await sleep(300);
    out[name] = {
      "field of the keepMounted panel in the HTML": inHtml,
      "panel hidden in the HTML":
        panel === null ? "(no panel)" : !(panel as HTMLElement).checkVisibility(),
      "posted before hydration": before,
      "at hydration": atHydration,
      "300 ms later": data(host),
      "the same input element": host.querySelector("[name=a]") !== null,
      "effects of the hidden panel": effects.join(", "),
      "hydration errors": errors,
    };
    root.unmount();
    host.remove();
  }
  expect(out).toEqual("see");
});

it("3: a Dialog with a form around Tabs, and Tabs in a portal out of the form", async () => {
  G.FORM_MODE = true;
  const out: Record<string, unknown> = {};
  {
    effects.length = 0;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    root.render(
      <Dialog.Root defaultOpen>
        <Dialog.Trigger>open</Dialog.Trigger>
        <Dialog.Popup>
          <Dialog.Title>t</Dialog.Title>
          <Dialog.Form render={<Form.Root />} action={() => {}}>
            {tabs()}
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await sleep(400);
    out["Dialog.Form with Form.Root"] = `${data(host)}; effects: ${effects.join(", ")}`;
    root.unmount();
    host.remove();
  }
  {
    effects.length = 0;
    const host = document.createElement("div");
    const outside = document.createElement("div");
    document.body.append(host, outside);
    const root = createRoot(host);
    root.render(<form>{createPortal(tabs(), outside)}</form>);
    await sleep(400);
    out["Tabs in a portal out of a native form"] =
      `form posts: ${data(host)}; effects of the hidden panel: ${effects.join(", ") || "none"}`;
    root.unmount();
    host.remove();
    outside.remove();
  }
  {
    effects.length = 0;
    const host = document.createElement("div");
    const outside = document.createElement("div");
    document.body.append(host, outside);
    const root = createRoot(host);
    root.render(<Form.Root action={() => {}}>{createPortal(tabs(), outside)}</Form.Root>);
    await sleep(400);
    out["Tabs in a portal out of a Form.Root"] =
      `form posts: ${data(host)}; effects of the hidden panel: ${effects.join(", ") || "none"}`;
    root.unmount();
    host.remove();
    outside.remove();
  }
  expect(out).toEqual("see");
});

it("4: a Panel's transition, and a Toast.Viewport in a hidden panel", async () => {
  const out: Record<string, unknown> = {};
  for (const mode of [false, true]) {
    G.FORM_MODE = mode;
    const row: Record<string, unknown> = {};
    {
      const calls: number[] = [];
      const original = document.startViewTransition?.bind(document);
      if (original)
        document.startViewTransition = ((cb: never) => (calls.push(1), original(cb))) as never;
      const host = document.createElement("div");
      document.body.append(host);
      const root = createRoot(host);
      root.render(<form>{tabs(true)}</form>);
      await sleep(400);
      calls.length = 0;
      (host.querySelectorAll("[role=tab]")[0] as HTMLElement).click();
      await sleep(600);
      row["view transitions at a switch"] = calls.length;
      if (original) document.startViewTransition = original;
      root.unmount();
      host.remove();
    }
    {
      const manager = createToastManager();
      const said: string[] = [];
      const proto = Element.prototype as { ariaNotify?: (m: string, o?: unknown) => void };
      const original = proto.ariaNotify;
      if (original)
        proto.ariaNotify = function (this: unknown, m: string, o?: unknown) {
          said.push(m);
          return original.call(this, m, o);
        };
      const host = document.createElement("div");
      document.body.append(host);
      const root = createRoot(host);
      root.render(
        <form>
          <Tabs.Root defaultValue="a">
            <Tabs.List aria-label="t">
              <Tabs.Tab value="a">A</Tabs.Tab>
              <Tabs.Tab value="b">B</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="a">
              <Toast.Viewport manager={manager} data-testid="viewport">
                {(state) =>
                  state.toasts.map((x) => (
                    <Toast.Root key={x.id} toast={x} data-testid="toast">
                      <Toast.Title />
                    </Toast.Root>
                  ))
                }
              </Toast.Viewport>
            </Tabs.Panel>
            <Tabs.Panel value="b">b</Tabs.Panel>
          </Tabs.Root>
        </form>,
      );
      await sleep(300);
      (host.querySelectorAll("[role=tab]")[1] as HTMLElement).click();
      await sleep(300);
      const count = () => document.querySelectorAll("[data-testid=toast]").length;
      manager.add({ title: "saved", duration: 1000 });
      await sleep(300);
      const shownWhileHidden = `${count()} in the DOM, visible ${document.querySelector<HTMLElement>("[data-testid=toast]")?.checkVisibility() ?? false}, announced ${said.length}`;
      await sleep(1500);
      const afterItsTime = count();
      (host.querySelectorAll("[role=tab]")[0] as HTMLElement).click();
      await sleep(400);
      row["a toast added while its Viewport's panel is hidden"] =
        `${shownWhileHidden}; after its 1 s: ${afterItsTime} in the DOM; back in the tab: ${count()} shown, announced ${said.length}`;
      if (original) proto.ariaNotify = original;
      root.unmount();
      host.remove();
    }
    out[mode ? "hidden attribute" : "<Activity>"] = row;
  }
  expect(out).toEqual("see");
});
