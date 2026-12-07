// The event log with real input (#288, testing.md 10.1 "Event log"), three engines: a real light
// dismiss of a Popover (the platform's own close) is one fact entry, and a real hover open of a
// HoverCard is one request entry. JS-free mode (#299, conventions 16.6): the browser's own
// invokers, Escape, light dismiss, interest and an open before hydration, as facts. The jsdom rows (event-log-provider.test.tsx,
// event-log-owners.test.tsx, the shared overlay suite) cover the rest.
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment, onCleanup, quietPeriod } from "../__tests__/browser-helpers.js";
import { supportsInterestFor } from "../__tests__/engine.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Dialog } from "../dialog/index.js";
import { HoverCard } from "../hover-card/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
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

const jsFree = (value: boolean, reason: Row["reason"], component = "Popover"): Row => ({
  kind: "fact",
  component,
  value,
  reason,
});
const isShown = (id: string) => screen.getByTestId(id).matches(":popover-open");
const isOpenDialog = (id: string) => (screen.getByTestId(id) as HTMLDialogElement).open;

describe("JS-free mode (browser, #299)", () => {
  function Filters({ log }: { log: (entry: EventLogEntry) => void }) {
    return (
      <div style={{ padding: 80 }}>
        <EventLogProvider onEvent={log}>
          <Popover.Root>
            <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="Filters" style={{ margin: 0 }}>
              Content
            </Popover.Popup>
          </Popover.Root>
        </EventLogProvider>
        <button type="button" data-testid="elsewhere" style={{ marginTop: 200 }}>
          Elsewhere
        </button>
      </div>
    );
  }

  it("a Popover: the Trigger opens and closes it ('activate'), Escape and light dismiss are 'dismiss'", async () => {
    const { log, rows } = logger();
    render(<Filters log={log} />);
    const trigger = screen.getByTestId("trigger");
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(isShown("popup")).toBe(true));
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(isShown("popup")).toBe(false));
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(isShown("popup")).toBe(true));
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(isShown("popup")).toBe(false));
    await userEvent.click(trigger);
    await vi.waitFor(() => expect(isShown("popup")).toBe(true));
    await userEvent.click(screen.getByTestId("elsewhere"));
    await vi.waitFor(() => expect(isShown("popup")).toBe(false));
    await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(6));
    expect(rows()).toEqual([
      jsFree(true, "activate"),
      jsFree(false, "activate"),
      jsFree(true, "activate"),
      jsFree(false, "dismiss"),
      jsFree(true, "activate"),
      jsFree(false, "dismiss"),
    ]);
  });

  it("a Dialog: the Trigger, the Close part ('activate') and Escape ('dismiss')", async () => {
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Dialog.Root>
          <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="popup" aria-label="Edit">
            <Dialog.Close data-testid="close">Done</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      </EventLogProvider>,
    );
    await userEvent.click(screen.getByTestId("trigger"));
    await vi.waitFor(() => expect(isOpenDialog("popup")).toBe(true));
    await userEvent.click(screen.getByTestId("close"));
    await vi.waitFor(() => expect(isOpenDialog("popup")).toBe(false));
    await userEvent.click(screen.getByTestId("trigger"));
    await vi.waitFor(() => expect(isOpenDialog("popup")).toBe(true));
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(isOpenDialog("popup")).toBe(false));
    await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(4));
    expect(rows()).toEqual([
      jsFree(true, "activate", "Dialog"),
      jsFree(false, "activate", "Dialog"),
      jsFree(true, "activate", "Dialog"),
      jsFree(false, "dismiss", "Dialog"),
    ]);
  });

  it("an AlertDialog: Cancel and Action are 'activate'", async () => {
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <AlertDialog.Root>
          <AlertDialog.Trigger data-testid="trigger">Delete</AlertDialog.Trigger>
          <AlertDialog.Popup data-testid="popup">
            <AlertDialog.Title>Delete?</AlertDialog.Title>
            <AlertDialog.Cancel data-testid="cancel">Cancel</AlertDialog.Cancel>
            <AlertDialog.Action data-testid="confirm">Delete</AlertDialog.Action>
          </AlertDialog.Popup>
        </AlertDialog.Root>
      </EventLogProvider>,
    );
    for (const part of ["cancel", "confirm"]) {
      await userEvent.click(screen.getByTestId("trigger"));
      await vi.waitFor(() => expect(isOpenDialog("popup")).toBe(true));
      await userEvent.click(screen.getByTestId(part));
      await vi.waitFor(() => expect(isOpenDialog("popup")).toBe(false));
    }
    await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(4));
    expect(rows()).toEqual([
      jsFree(true, "activate", "AlertDialog"),
      jsFree(false, "activate", "AlertDialog"),
      jsFree(true, "activate", "AlertDialog"),
      jsFree(false, "activate", "AlertDialog"),
    ]);
  });

  it("a NavigationMenu: opening a second Item logs the first's close ('dismiss') and the second's open", async () => {
    const { log } = logger();
    const item = (name: string) => (
      <EventLogProvider id={name}>
        <NavigationMenu.Item>
          <NavigationMenu.Trigger data-testid={`${name}-trigger`}>{name}</NavigationMenu.Trigger>
          <NavigationMenu.Popup data-testid={name} style={{ margin: 0 }}>
            <NavigationMenu.Link href={`#${name}`}>{name} link</NavigationMenu.Link>
          </NavigationMenu.Popup>
        </NavigationMenu.Item>
      </EventLogProvider>
    );
    render(
      <div style={{ padding: 40 }}>
        <EventLogProvider onEvent={log}>
          <NavigationMenu.Root aria-label="Main">
            <NavigationMenu.List>
              {item("products")}
              {item("docs")}
            </NavigationMenu.List>
          </NavigationMenu.Root>
        </EventLogProvider>
      </div>,
    );
    await userEvent.click(screen.getByTestId("products-trigger"));
    await vi.waitFor(() => expect(isShown("products")).toBe(true));
    // The open panel covers the next Trigger: reach it with the keyboard.
    screen.getByTestId("docs-trigger").focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(isShown("docs")).toBe(true));
    expect(isShown("products")).toBe(false);
    await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(3));
    const of = (scope: string) =>
      log.mock.calls
        .map(([e]) => e)
        .filter((e) => e.scope[0] === scope)
        .map((e) => ({ kind: e.kind, value: e.value, reason: e.reason }));
    // Each Item's own order; the order across Items is the engine's.
    expect(of("products")).toEqual([
      { kind: "fact", value: true, reason: "activate" },
      { kind: "fact", value: false, reason: "dismiss" },
    ]);
    expect(of("docs")).toEqual([{ kind: "fact", value: true, reason: "activate" }]);
  });

  describe("Popover.experimental_InterestTrigger", () => {
    function Interest({ log }: { log: (entry: EventLogEntry) => void }) {
      return (
        <div style={{ padding: "40px 160px" }}>
          <button type="button" data-testid="outside" style={{ display: "block" }}>
            Outside
          </button>
          <EventLogProvider onEvent={log}>
            <Popover.Root>
              <Popover.experimental_InterestTrigger
                data-testid="interest"
                style={{ display: "block", width: 100, height: 30, interestDelay: "0s" }}
              >
                @ada
              </Popover.experimental_InterestTrigger>
              <Popover.Popup data-testid="popup" aria-label="Ada" style={{ margin: 0 }}>
                Ada Lovelace
              </Popover.Popup>
            </Popover.Root>
          </EventLogProvider>
        </div>
      );
    }

    it.runIf(supportsInterestFor)(
      "interest opens ('activate'), lost interest closes ('dismiss')",
      async () => {
        const { log, rows } = logger();
        render(<Interest log={log} />);
        await userEvent.hover(screen.getByTestId("interest"));
        await vi.waitFor(() => expect(isShown("popup")).toBe(true));
        await userEvent.hover(screen.getByTestId("outside"));
        await vi.waitFor(() => expect(isShown("popup")).toBe(false), { timeout: 2000 });
        await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(2));
        expect(rows()).toEqual([jsFree(true, "activate"), jsFree(false, "dismiss")]);
      },
    );

    it.runIf(!supportsInterestFor)(
      "without Interest Invokers hover opens nothing: no entry",
      async () => {
        const { log } = logger();
        render(<Interest log={log} />);
        await userEvent.hover(screen.getByTestId("interest"));
        await quietPeriod(200, "no interest open in this engine");
        expect(isShown("popup")).toBe(false);
        expect(log).not.toHaveBeenCalled();
      },
    );
  });

  it("a Dialog's Close and the light dismiss of a Popover inside it: both logged", async () => {
    const { log } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Dialog.Root>
          <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="dialog" aria-label="Edit" style={{ padding: 40 }}>
            <EventLogProvider id="inner">
              <Popover.Root>
                <Popover.Trigger data-testid="inner-trigger">Help</Popover.Trigger>
                <Popover.Popup data-testid="inner" aria-label="Help" style={{ margin: 0 }}>
                  Help text
                </Popover.Popup>
              </Popover.Root>
            </EventLogProvider>
            <Dialog.Close data-testid="close" style={{ marginTop: 120, display: "block" }}>
              Done
            </Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      </EventLogProvider>,
    );
    await userEvent.click(screen.getByTestId("trigger"));
    await vi.waitFor(() => expect(isOpenDialog("dialog")).toBe(true));
    await userEvent.click(screen.getByTestId("inner-trigger"));
    await vi.waitFor(() => expect(isShown("inner")).toBe(true));
    log.mockClear();
    await userEvent.click(screen.getByTestId("close"));
    await vi.waitFor(() => expect(isOpenDialog("dialog")).toBe(false));
    await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(2));
    const entries = log.mock.calls.map(([e]) => [e.component, e.value, e.reason, e.scope]);
    // The order between a dialog's `close` and a popover's `toggle` is the engine's.
    expect(entries).toEqual(
      expect.arrayContaining([
        ["Dialog", false, "activate", []],
        ["Popover", false, "dismiss", ["inner"]],
      ]),
    );
  });

  it("an open by a real click before hydration: one fact (true, 'platform')", async () => {
    const { log, rows } = logger();
    const ui: ReactNode = <Filters log={log} />;
    const container = document.createElement("div");
    container.innerHTML = renderToString(ui);
    document.body.append(container);
    await userEvent.click(container.querySelector<HTMLElement>("[data-testid=trigger]")!);
    expect(container.querySelector("[data-testid=popup]")!.matches(":popover-open")).toBe(true);
    const root = hydrateRoot(container, ui);
    onCleanup(() => {
      root.unmount();
      container.remove();
    });
    await quietPeriod(100, "the open's toggle and the hydration commit");
    expect(rows()).toEqual([jsFree(true, "platform")]);
  });
});
