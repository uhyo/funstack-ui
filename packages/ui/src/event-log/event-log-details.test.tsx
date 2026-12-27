// The event log of a JS-free Collapsible and Accordion (#293, conventions 16.8), jsdom: when the
// listeners exist, and what the mode keeps. The browser's own toggles, with their order and
// reasons, are event-log-details.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Activity, StrictMode } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { flushTasks } from "../__tests__/helpers.js";
import { Accordion } from "../accordion/index.js";
import { Collapsible } from "../collapsible/index.js";
import { EventLogProvider } from "./index.js";
import type { EventLogEntry } from "./index.js";

const parts = (root: object = {}, collapsible: object = {}) => (
  <>
    <Collapsible.Root data-testid="c" {...collapsible}>
      <Collapsible.Trigger>More</Collapsible.Trigger>
      <Collapsible.Panel>Text</Collapsible.Panel>
    </Collapsible.Root>
    <Accordion.Root {...root}>
      <Accordion.Item value="a" data-testid="a">
        <Accordion.Trigger>A</Accordion.Trigger>
        <Accordion.Panel>Panel</Accordion.Panel>
      </Accordion.Item>
    </Accordion.Root>
  </>
);

/** Sets `open` as a script does and delivers the `toggle` (jsdom queues none of its own here). */
async function toggle(id: string, open: boolean) {
  const element = screen.getByTestId<HTMLDetailsElement>(id);
  await act(async () => {
    element.open = open;
    element.dispatchEvent(new Event("toggle"));
  });
  await flushTasks(1);
}

/** How many `click` and `toggle` listeners are added to and removed from a `<details>` itself. */
function spyListeners() {
  const add = vi.spyOn(HTMLElement.prototype, "addEventListener");
  const remove = vi.spyOn(HTMLElement.prototype, "removeEventListener");
  const count = (spy: typeof add | typeof remove, type: string) =>
    spy.mock.calls.filter(
      ([t], i) => t === type && (spy.mock.contexts[i] as unknown) instanceof HTMLDetailsElement,
    ).length;
  return () => ({
    click: [count(add, "click"), count(remove, "click")],
    toggle: [count(add, "toggle"), count(remove, "toggle")],
  });
}

describe("listeners (16.8 item 5)", () => {
  const under = (ui: ReactNode) => <EventLogProvider onEvent={() => {}}>{ui}</EventLogProvider>;
  /** Of a mount and an unmount of `ui`. React has its own `toggle` one on every <details>. */
  const listeners = (ui: ReactNode) => {
    const counts = spyListeners();
    render(ui).unmount();
    const result = counts();
    vi.restoreAllMocks();
    return result;
  };

  it("a click and a toggle listener per <details> under a provider, removed with it; none outside", () => {
    const outside = listeners(parts());
    expect(outside.click).toEqual([0, 0]);
    const inside = listeners(under(parts()));
    expect(inside.click).toEqual([2, 2]);
    expect(inside.toggle).toEqual(outside.toggle.map((n) => n + 2));
  });

  it("none in library mode under a provider", () => {
    const library = parts({ defaultValue: [] }, { defaultOpen: false });
    expect(listeners(under(library))).toEqual(listeners(library));
  });
});

describe("what the mode keeps", () => {
  it("the server HTML and the rendered markup are the same under a provider", () => {
    const log = vi.fn();
    const html = renderToString(<EventLogProvider onEvent={log}>{parts()}</EventLogProvider>);
    expect(html).toBe(renderToString(parts()));
    expect(log).not.toHaveBeenCalled();
  });

  it("an item rendered open logs nothing at mount; an Item outside a Root logs nothing at all", async () => {
    const log = vi.fn();
    render(
      <StrictMode>
        <EventLogProvider onEvent={log}>
          <Accordion.Root>
            <Accordion.Item value="a" defaultOpen data-testid="a">
              <Accordion.Trigger>A</Accordion.Trigger>
            </Accordion.Item>
          </Accordion.Root>
          <Accordion.Item value="alone" data-testid="alone">
            <Accordion.Trigger>Alone</Accordion.Trigger>
          </Accordion.Item>
        </EventLogProvider>
      </StrictMode>,
    );
    await flushTasks(2);
    await toggle("alone", true);
    expect(log).not.toHaveBeenCalled();
    await toggle("a", false);
    expect(log.mock.calls.map(([e]) => [e.added, e.removed, "value" in e])).toEqual([
      [[], ["a"], false],
    ]);
  });

  it("a render element keeps its own onClick and onToggle", async () => {
    const onClick = vi.fn();
    const onToggle = vi.fn();
    render(
      <EventLogProvider onEvent={() => {}}>
        <Collapsible.Root data-testid="c" render={<details onToggle={onToggle} />}>
          <Collapsible.Trigger render={<summary onClick={onClick} />}>More</Collapsible.Trigger>
        </Collapsible.Root>
      </EventLogProvider>,
    );
    act(() => screen.getByText("More").click());
    await toggle("c", true);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalled();
  });

  it("an <Activity> that hides and shows the part logs nothing for it, and a change meanwhile once", async () => {
    const entries: EventLogEntry[] = [];
    const ui = (mode: "visible" | "hidden") => (
      <EventLogProvider onEvent={(e) => entries.push(e)}>
        <Activity mode={mode}>{parts()}</Activity>
      </EventLogProvider>
    );
    const { rerender } = render(ui("visible"));
    await toggle("c", true);
    rerender(ui("hidden"));
    rerender(ui("visible"));
    await flushTasks(2);
    expect(entries.map((e) => [e.value, e.reason])).toEqual([[true, "platform"]]);
    rerender(ui("hidden"));
    screen.getByTestId<HTMLDetailsElement>("c").open = false;
    await flushTasks(2);
    rerender(ui("visible"));
    await flushTasks(2);
    expect(entries.map((e) => [e.value, e.reason])).toEqual([
      [true, "platform"],
      [false, "platform"],
    ]);
  });

  it("a changed scope is used without attaching again", async () => {
    const entries: EventLogEntry[] = [];
    const ui = (id: string) => (
      <EventLogProvider id={id} onEvent={(e) => entries.push(e)}>
        {parts()}
      </EventLogProvider>
    );
    const { rerender } = render(ui("x"));
    const counts = spyListeners();
    rerender(ui("y"));
    expect(counts()).toEqual({ click: [0, 0], toggle: [0, 0] });
    await toggle("a", true);
    expect(entries[0]!.scope).toEqual(["y"]);
  });
});
