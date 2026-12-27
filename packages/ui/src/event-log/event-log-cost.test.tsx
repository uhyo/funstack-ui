// What the event log costs (#293, testing.md 10.1 "Event log", the cost rows), jsdom: a collection
// reads the log's context in its Root, not per item, and an entry is built only for a provider
// that listens.
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useControllableAction } from "../internal/action/use-controllable-action.js";
import { createActionDetails } from "../internal/action/action-details.js";
import { Listbox } from "../listbox/index.js";
import { EventLogProvider } from "./index.js";

const COUNT = 3000;

describe("a 3,000-option Listbox", () => {
  it("reads the log's context in the Root only: a changed scope renders no option", () => {
    let optionRenders = 0;
    const options = Array.from({ length: COUNT }, (_, i) => (
      <Listbox.Option
        key={i}
        value={`v${i}`}
        render={(props) => {
          optionRenders++;
          return <div {...props} />;
        }}
      >
        {i}
      </Listbox.Option>
    ));
    const list = (
      <Listbox.Root selectionMode="multiple">
        <Listbox.List aria-label="L">{options}</Listbox.List>
      </Listbox.Root>
    );
    const onEvent = vi.fn();
    const ui = (id: string) => (
      <EventLogProvider id={id} onEvent={onEvent}>
        {list}
      </EventLogProvider>
    );
    const { rerender } = render(ui("a"));
    expect(optionRenders).toBeGreaterThanOrEqual(COUNT);
    optionRenders = 0;
    rerender(ui("b"));
    expect(optionRenders).toBe(0);
    act(() => screen.getByText("7").click());
    // The Root did take the new scope, so the change reached it.
    expect(onEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ component: "Listbox", added: ["v7"], scope: ["b"] }),
    );
    // Under a second alone; a loaded machine needs more than the default timeout.
  }, 30_000);
});

describe("an entry is built only for a provider that listens", () => {
  const toValue = vi.fn((next: boolean) => next);
  function Owner() {
    const { dispatch } = useControllableAction<boolean, ReturnType<typeof details>>({
      controlled: undefined,
      defaultValue: false,
      initialValue: false,
      action: undefined,
      transitionTypes: () => [],
      warn: { component: "Owner", prop: "value" },
      log: { component: "Owner", state: "value", value: toValue },
    });
    return <button onClick={(e) => dispatch(true, details(e.nativeEvent))}>go</button>;
  }
  const details = (event: Event) => createActionDetails(event, { reason: "activate" as const });

  it.each<[string, (ui: ReactNode) => ReactNode, number]>([
    ["no provider", (ui) => ui, 0],
    ["an id-only provider", (ui) => <EventLogProvider id="a">{ui}</EventLogProvider>, 0],
    ["one listener", (ui) => <EventLogProvider onEvent={() => {}}>{ui}</EventLogProvider>, 1],
    [
      "two listeners",
      (ui) => (
        <EventLogProvider onEvent={() => {}}>
          <EventLogProvider onEvent={() => {}}>{ui}</EventLogProvider>
        </EventLogProvider>
      ),
      1,
    ],
  ])("%s", (_, wrap, builds) => {
    toValue.mockClear();
    render(wrap(<Owner />));
    act(() => screen.getByText("go").click());
    expect(toValue).toHaveBeenCalledTimes(builds);
  });
});
