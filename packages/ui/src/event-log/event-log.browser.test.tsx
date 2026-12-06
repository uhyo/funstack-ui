// The event log with real input (#288, testing.md 10.1 "Event log"), three engines: a real light
// dismiss of a Popover (the platform's own close) is one fact entry, and a real hover open of a
// HoverCard is one request entry. The jsdom rows (event-log-provider.test.tsx,
// event-log-owners.test.tsx, the shared overlay suite) cover the rest.
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment } from "../__tests__/browser-helpers.js";
import { HoverCard } from "../hover-card/index.js";
import { Popover } from "../popover/index.js";
import { EventLogProvider } from "./index.js";
import type { EventLogEntry } from "./index.js";

type Row = Pick<EventLogEntry, "kind" | "component" | "value" | "reason">;

function logger() {
  const log = vi.fn<(entry: EventLogEntry) => void>();
  const rows = (): Row[] =>
    log.mock.calls.map(([e]) => ({
      kind: e.kind,
      component: e.component,
      value: e.value,
      reason: e.reason,
    }));
  return { log, rows };
}

beforeEach(() => {
  leaveActEnvironment();
});

afterEach(async () => {
  await userEvent.unhover(document.body);
});

describe("EventLogProvider (browser)", () => {
  it("a real light dismiss of a Popover is one fact entry", async () => {
    const { log, rows } = logger();
    render(
      <div style={{ padding: 80 }}>
        <EventLogProvider onEvent={log}>
          <Popover.Root defaultOpen={false}>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="P" style={{ margin: 0 }}>
              Content
            </Popover.Popup>
          </Popover.Root>
        </EventLogProvider>
        <button type="button" style={{ marginTop: 200 }}>
          Elsewhere
        </button>
      </div>,
    );
    const popup = () => screen.getByTestId("popup");
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await vi.waitFor(() => expect(popup().matches(":popover-open")).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Elsewhere" }));
    await vi.waitFor(() => expect(popup().matches(":popover-open")).toBe(false));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(rows()).toEqual([
      { kind: "request", component: "Popover", value: true, reason: "activate" },
      { kind: "fact", component: "Popover", value: false, reason: "dismiss" },
    ]);
  });

  it("a real hover open of a HoverCard is one request entry", async () => {
    const { log, rows } = logger();
    render(
      <div style={{ padding: 80 }}>
        <EventLogProvider onEvent={log}>
          <HoverCard.Root>
            <HoverCard.Trigger
              href="#ada"
              onClick={(event) => event.preventDefault()}
              style={{ display: "inline-block", width: 100, height: 24 }}
            >
              @ada
            </HoverCard.Trigger>
            <HoverCard.Popup data-testid="popup" style={{ margin: 0, width: 160 }}>
              Ada Lovelace
            </HoverCard.Popup>
          </HoverCard.Root>
        </EventLogProvider>
      </div>,
    );
    await userEvent.hover(screen.getByRole("link", { name: "@ada" }));
    await vi.waitFor(
      () => expect(screen.getByTestId("popup").matches(":popover-open")).toBe(true),
      { timeout: 2000 },
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(rows()).toEqual([
      { kind: "request", component: "HoverCard", value: true, reason: "activate" },
    ]);
  });
});
