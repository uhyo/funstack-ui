// The event log of a JS-free Collapsible and Accordion (#293, conventions 16.8), three engines:
// one fact per `<details>` the browser toggled, at its real `toggle`, with the reason of the real
// gesture. The listeners' lifetime and the render count are event-log-details.test.tsx (jsdom).
import { render, screen } from "@testing-library/react";
import { Profiler } from "react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment, onCleanup } from "../__tests__/browser-helpers.js";
import { Accordion } from "../accordion/index.js";
import type { AccordionRootProps } from "../accordion/index.js";
import { Collapsible } from "../collapsible/index.js";
import { EventLogProvider } from "./index.js";
import type { EventLogEntry } from "./index.js";

beforeEach(() => {
  leaveActEnvironment();
});

const byId = <E extends HTMLElement = HTMLDetailsElement>(id: string) => screen.getByTestId<E>(id);
/** Longer than the task a `toggle` is queued for. */
const settle = () => new Promise((done) => setTimeout(done, 80));

const open = (value: boolean, reason: string) => ({
  kind: "fact",
  component: "Collapsible",
  state: "open",
  value,
  reason,
  scope: [],
});
const item = (value: string, opened: boolean, reason: string) => ({
  kind: "fact",
  component: "Accordion",
  state: "value",
  added: opened ? [value] : [],
  removed: opened ? [] : [value],
  reason,
  scope: [],
});

function mount(ui: ReactNode): EventLogEntry[] {
  const entries: EventLogEntry[] = [];
  render(<EventLogProvider onEvent={(entry) => entries.push(entry)}>{ui}</EventLogProvider>);
  return entries;
}

const collapsible = (
  <Collapsible.Root data-testid="c">
    <Collapsible.Trigger data-testid="t">
      More <button type="button">Help</button>
    </Collapsible.Trigger>
    <Collapsible.Panel>Text</Collapsible.Panel>
  </Collapsible.Root>
);

const accordion = (props: Partial<AccordionRootProps> = {}, first: ReactNode = "Panel a") => (
  <Accordion.Root {...(props as AccordionRootProps)}>
    {["a", "b"].map((v) => (
      <Accordion.Item key={v} value={v} data-testid={v}>
        <Accordion.Trigger data-testid={`t-${v}`}>{v}</Accordion.Trigger>
        <Accordion.Panel>{v === "a" ? first : "Panel b"}</Accordion.Panel>
      </Accordion.Item>
    ))}
  </Accordion.Root>
);

describe("JS-free Collapsible", () => {
  it("a press and a key on the Trigger are 'activate', a script's toggle is 'platform'", async () => {
    const entries = mount(collapsible);
    await userEvent.click(byId("t"), { position: { x: 4, y: 4 } });
    await settle();
    byId<HTMLElement>("t").focus();
    await userEvent.keyboard("{Enter}");
    await settle();
    byId("c").open = true;
    await settle();
    expect(entries).toStrictEqual([
      open(true, "activate"),
      open(false, "activate"),
      open(true, "platform"),
    ]);
  });

  it("an open and a close inside one task log nothing, and leave no press behind", async () => {
    const entries = mount(collapsible);
    byId<HTMLElement>("t").click();
    byId("c").open = false;
    await settle();
    expect(entries).toEqual([]);
    byId("c").open = true;
    await settle();
    expect(entries).toStrictEqual([open(true, "platform")]);
  });

  it("a press on a button in the summary toggles nothing; a cancelled press is no press", async () => {
    const entries = mount(collapsible);
    await userEvent.click(screen.getByRole("button", { name: "Help" }));
    await settle();
    byId("t").addEventListener("click", (event) => event.preventDefault(), { once: true });
    await userEvent.click(byId("t"), { position: { x: 4, y: 4 } });
    await settle();
    expect(byId("c").open).toBe(false);
    expect(entries).toEqual([]);
    byId("c").open = true;
    await settle();
    expect(entries).toStrictEqual([open(true, "platform")]);
  });

  it("a disabled Trigger's press does not count for a later toggle", async () => {
    const entries = mount(
      <Collapsible.Root data-testid="c" disabled>
        <Collapsible.Trigger data-testid="t">More</Collapsible.Trigger>
        <Collapsible.Panel>Text</Collapsible.Panel>
      </Collapsible.Root>,
    );
    byId<HTMLElement>("t").click();
    await settle();
    expect(byId("c").open).toBe(false);
    byId("c").open = true;
    await settle();
    expect(entries).toStrictEqual([open(true, "platform")]);
  });

  it("toggled before hydration: one 'platform' fact, none for its queued toggle", async () => {
    const entries: EventLogEntry[] = [];
    const ui = (
      <EventLogProvider onEvent={(entry) => entries.push(entry)}>
        {collapsible}
        {accordion()}
      </EventLogProvider>
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(ui);
    document.body.append(container);
    for (const id of ["c", "b"]) {
      container.querySelector<HTMLDetailsElement>(`[data-testid="${id}"]`)!.open = true;
    }
    const root = hydrateRoot(container, ui);
    onCleanup(() => {
      root.unmount();
      container.remove();
    });
    await settle();
    expect(entries).toStrictEqual([open(true, "platform"), item("b", true, "platform")]);
    await userEvent.click(byId("t-b"));
    await settle();
    expect(entries.slice(2)).toStrictEqual([item("b", false, "activate")]);
  });

  it("nothing re-renders", async () => {
    let commits = 0;
    const entries = mount(
      <Profiler id="p" onRender={() => commits++}>
        {collapsible}
        {accordion()}
      </Profiler>,
    );
    await settle();
    const before = commits;
    await userEvent.click(byId("t"), { position: { x: 4, y: 4 } });
    await userEvent.click(byId("t-a"));
    await settle();
    expect(entries).toHaveLength(2);
    expect(commits).toBe(before);
  });
});

describe("JS-free Accordion", () => {
  it("one fact per item, with the item in added or removed and no value", async () => {
    const entries = mount(accordion());
    await userEvent.click(byId("t-a"));
    await settle();
    await userEvent.click(byId("t-b"));
    await settle();
    await userEvent.click(byId("t-a"));
    await settle();
    expect(entries).toStrictEqual([
      item("a", true, "activate"),
      item("b", true, "activate"),
      item("a", false, "activate"),
    ]);
  });

  it("exclusive: the item the browser closed is 'platform', in the browser's order", async () => {
    const entries = mount(accordion({ exclusive: true }));
    await userEvent.click(byId("t-a"));
    await settle();
    const order: string[] = [];
    for (const id of ["a", "b"]) byId(id).addEventListener("toggle", () => order.push(id));
    await userEvent.click(byId("t-b"));
    await settle();
    expect(byId("a").open).toBe(false);
    const facts = { a: item("a", false, "platform"), b: item("b", true, "activate") };
    expect(entries.slice(1)).toStrictEqual(order.map((id) => facts[id as "a" | "b"]));
    // Measured, the same in every engine: the pressed item first.
    expect(order).toEqual(["b", "a"]);
  });

  it("a Collapsible and an Accordion inside a panel log for themselves only", async () => {
    const entries = mount(
      accordion(
        {},
        <>
          {collapsible}
          <Accordion.Item value="outside" data-testid="outside">
            <Accordion.Trigger data-testid="t-outside">In the same Root</Accordion.Trigger>
          </Accordion.Item>
        </>,
      ),
    );
    await userEvent.click(byId("t-a"));
    await settle();
    await userEvent.click(byId("t"), { position: { x: 4, y: 4 } });
    await settle();
    byId("a").open = false;
    await settle();
    // The press inside the panel was the inner one's, not a's.
    expect(entries).toStrictEqual([
      item("a", true, "activate"),
      open(true, "activate"),
      item("a", false, "platform"),
    ]);
  });
});
