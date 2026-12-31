// proto: the gate when nothing is behind at all (only the selected panel exists, or every panel
// is `until-found`): the hold ends inside the dispatch of the stopped `submit` event.
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Tabs } from "./tabs/index.js";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

it.each([undefined, "until-found", false] as const)(
  "keepMounted=%s, no tab visited",
  async (keepMounted) => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const posts: string[] = [];
    root.render(
      <form
        onSubmit={(e) => {
          e.preventDefault();
          posts.push(new URLSearchParams(new FormData(e.currentTarget) as never).toString());
        }}
      >
        <Tabs.Root defaultValue="a">
          <Tabs.List aria-label="t">
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a" keepMounted={keepMounted}>
            <input name="a" defaultValue="a" />
          </Tabs.Panel>
          <Tabs.Panel value="b" keepMounted={keepMounted}>
            <input name="b" defaultValue="b" />
          </Tabs.Panel>
        </Tabs.Root>
        <button type="submit">Save</button>
      </form>,
    );
    await sleep(200);
    // A real click: a microtask checkpoint follows every listener of the `submit` event.
    await userEvent.click(host.querySelector("button[type=submit]") as HTMLElement);
    await sleep(300);
    root.unmount();
    host.remove();
    expect(posts).toHaveLength(1);
  },
);
