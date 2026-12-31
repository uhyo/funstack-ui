// proto dev/gaps, gap 1: what a panel that stays mounted (hidden) keeps, and what it costs.
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Tabs } from "./tabs/index.js";
import { TextField } from "./text-field/index.js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log: string[] = [];
function Ticker() {
  useEffect(() => {
    log.push("effect on");
    return () => void log.push("effect off");
  }, []);
  const [n] = useState(() => Math.random());
  return <span data-testid="local">{n}</span>;
}

function App({ keep, submitted }: { keep: false | undefined; submitted: (d: FormData) => void }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitted(new FormData(e.currentTarget));
      }}
    >
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
          <Tabs.Tab value="c">C</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" keepMounted={keep}>
          <TextField
            aria-label="name"
            defaultValue="saved"
            valueCommitAction={async (_next, details) => {
              await sleep(30);
              details.keepDraft("refused");
            }}
          />
          <input name="plain" aria-label="plain" defaultValue="" />
          <input name="req" aria-label="req" required defaultValue="" />
          <Ticker />
        </Tabs.Panel>
        <Tabs.Panel value="b" keepMounted={keep}>
          <input name="inb" defaultValue="b" />
          <button type="submit">Save</button>
        </Tabs.Panel>
        <Tabs.Panel value="c" keepMounted={keep}>
          <input name="inc" defaultValue="c" />
        </Tabs.Panel>
      </Tabs.Root>
    </form>
  );
}

for (const keep of [undefined, false] as const) {
  it(`gap 1: switch away and back, ${keep === undefined ? "visited panels kept (prototype default)" : "keepMounted={false} (today)"}`, async () => {
    log.length = 0;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    let data: FormData | null = null;
    root.render(<App keep={keep} submitted={(d) => (data = d)} />);
    await sleep(100);
    const q = (s: string) => host.querySelector(s) as HTMLElement;
    const name = () => q("[aria-label=name]") as HTMLInputElement;
    const local0 = q("[data-testid=local]").textContent;
    await userEvent.fill(name(), "typed");
    await userEvent.keyboard("{Enter}");
    await sleep(150);
    const before = { text: name().value, unsaved: name().hasAttribute("data-unsaved") };
    await userEvent.fill(q("[aria-label=plain]") as HTMLInputElement, "plain text");
    await userEvent.click(host.querySelectorAll("[role=tab]")[1] as HTMLElement);
    await sleep(150);
    const hiddenA = q("[aria-label=name]") !== null;
    const valid = (host.querySelector("form") as HTMLFormElement).checkValidity();
    await userEvent.click(q("button[type=submit]"));
    await sleep(100);
    const submitted = data === null ? null : [...(data as FormData).keys()].sort().join(",");
    await userEvent.click(host.querySelectorAll("[role=tab]")[0] as HTMLElement);
    await sleep(150);
    const after = {
      text: name().value,
      unsaved: name().hasAttribute("data-unsaved"),
      plain: (q("[aria-label=plain]") as HTMLInputElement).value,
      sameLocal: q("[data-testid=local]").textContent === local0,
    };
    root.unmount();
    host.remove();
    expect({ before, hiddenA, valid, submitted, after, log: log.join(" | ") }).toEqual(
      keep === undefined
        ? {
            before: { text: "typed", unsaved: true },
            hiddenA: true,
            valid: false,
            submitted: null,
            after: { text: "typed", unsaved: true, plain: "plain text", sameLocal: true },
            log: "effect on | effect off | effect on | effect off",
          }
        : {
            before: { text: "typed", unsaved: true },
            hiddenA: false,
            valid: true,
            submitted: "inb",
            after: { text: "saved", unsaved: false, plain: "", sameLocal: false },
            log: "effect on | effect off | effect on | effect off",
          },
    );
  });
}
