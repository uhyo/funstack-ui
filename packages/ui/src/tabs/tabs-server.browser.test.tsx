// The server HTML of a Tabs and its hydration (tabs.md 5.4 point 4): the server cannot see a form,
// so every kept panel is hidden the plain way until the Tabs has hydrated.
import { Suspense, use, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToReadableStream, renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaveActEnvironment, sleep } from "../__tests__/browser-helpers.js";
import { onCleanup } from "../__tests__/cleanups.js";
import { deferred } from "../__tests__/helpers.js";
import { Form } from "../form/index.js";
import { Tabs } from "./index.js";

const byId = (id: string) => document.querySelector<HTMLInputElement>(`[data-testid="${id}"]`)!;

function Page({ a }: { a: ReactNode }) {
  return (
    <Tabs.Root defaultValue="b">
      <Tabs.List aria-label="t">
        <Tabs.Tab value="a">A</Tabs.Tab>
        <Tabs.Tab value="b">B</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="a" keepMounted data-testid="panel-a">
        {a}
      </Tabs.Panel>
      <Tabs.Panel value="b">
        <input name="b" data-testid="b" defaultValue="b" />
      </Tabs.Panel>
    </Tabs.Root>
  );
}

describe("hydration", () => {
  beforeEach(() => leaveActEnvironment());

  it.each(["<form>", "Form.Root", "no form"])("%s", async (kind) => {
    const log: string[] = [];
    let mounts = 0;
    function A() {
      useState(() => void mounts++);
      useEffect(() => {
        log.push("on");
        return () => void log.push("off");
      }, []);
      return <input name="a" data-testid="a" defaultValue="a" />;
    }
    const page = <Page a={<A />} />;
    const app =
      kind === "<form>" ? (
        <form>{page}</form>
      ) : kind === "Form.Root" ? (
        <Form.Root action={() => {}}>{page}</Form.Root>
      ) : (
        <main>{page}</main>
      );
    const container = document.body.appendChild(document.createElement("div"));
    // Over the `hidden` attribute.
    container.innerHTML = `<style>[role=tabpanel] { display: block }</style><div>${renderToString(app)}</div>`;
    onCleanup(() => container.remove());
    const root = container.lastElementChild!;
    const entries = () => {
      const form = document.querySelector("form");
      return form && [...new FormData(form)].map(([name, value]) => `${name}=${String(value)}`);
    };
    const inForm = kind !== "no form";
    // Before any script.
    expect(entries()).toEqual(inForm ? ["a=a", "b=b"] : null);
    expect(byId("a").checkVisibility()).toBe(false);
    const elements = [byId("a"), byId("b"), byId("panel-a")];
    byId("b").value = "typed";
    byId("b").defaultValue = "b";

    let bad = "";
    const check = () => {
      if (!elements.every((element) => element.isConnected)) bad = "an element was replaced";
      if (byId("a").checkVisibility()) bad = "on screen";
    };
    const observer = new MutationObserver(check);
    observer.observe(root, { attributes: true, childList: true, subtree: true });
    const errors: unknown[] = [];
    const logged = vi.spyOn(console, "error");
    onCleanup(() => logged.mockRestore());
    mounts = 0;
    const app2 = hydrateRoot(root, app, { onRecoverableError: (error) => errors.push(error) });
    onCleanup(() => app2.unmount());
    await expect.poll(() => log.length).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) {
      check();
      await sleep(10);
    }
    observer.disconnect();
    expect(bad).toBe("");
    expect(errors).toEqual([]);
    expect(logged).not.toHaveBeenCalled();
    expect(mounts).toBe(1);
    expect(byId("b").value).toBe("typed");
    // Without a form it is an `<Activity>` from here on.
    expect(log).toEqual(inForm ? ["on"] : ["on", "off"]);
    expect(byId("panel-a").hidden).toBe(inForm);
  });
});

describe("a `keepMounted` panel that loads on the server", () => {
  /** Reads the response as it comes. */
  async function stream(ui: ReactNode) {
    let html = "";
    let sent = false;
    const done = (async () => {
      const response = await renderToReadableStream(ui);
      sent = true;
      const reader = response.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) return;
        html += chunk.value;
      }
    })();
    await sleep(60);
    return { html: () => html, sent: () => sent, done };
  }
  const B = 'data-testid="b"';
  const A = 'data-testid="a"';
  function setup() {
    const data = deferred<string>();
    const Loads = () => <input data-testid="a" defaultValue={use(data.promise)} />;
    return { a: <Loads />, load: () => data.resolve("a") };
  }

  it("no boundary: nothing is sent before", async () => {
    const { a, load } = setup();
    const response = await stream(<Page a={a} />);
    expect(response.sent()).toBe(false);
    load();
    await response.done;
    expect(response.html()).toContain(B);
    expect(response.html()).toContain(A);
  });

  it("the app's around the Tabs: its fallback, without the visible tab", async () => {
    const { a, load } = setup();
    const response = await stream(
      <main>
        <Suspense fallback="loading">
          <Page a={a} />
        </Suspense>
      </main>,
    );
    expect(response.html()).toContain("loading");
    // Sent as a hidden piece of the page, which React puts in place once the panel is ready.
    const page = new DOMParser().parseFromString(response.html(), "text/html");
    expect(page.querySelector("main [data-testid=b]")).toBeNull();
    load();
    await response.done;
    expect(response.html()).toContain(B);
  });

  it("one inside the panel: the page at once, and the field when it is there", async () => {
    const { a, load } = setup();
    const response = await stream(<Page a={<Suspense fallback="loading">{a}</Suspense>} />);
    expect(response.html()).toContain(B);
    expect(response.html()).toContain("loading");
    expect(response.html()).not.toContain(A);
    load();
    await response.done;
    expect(response.html()).toContain(A);
  });
});
