// The event log in JS-free mode (#299, conventions 16.6), jsdom: the rows the shared suite
// (`__tests__/overlay-event-log-suite.tsx`, "the event log in JS-free mode") does not reach: a
// Close part with `action`, the consumer's own invokers, nested popups and their scopes, a popup
// the library hides with its layer, a cancelled `method="dialog"` submit, the listener cleanup and
// a provider whose `id` changes. The gestures jsdom cannot perform are in event-log.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Activity, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { deferred, flushTasks, setupUser } from "../__tests__/helpers.js";
import { Dialog } from "../dialog/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { Popover } from "../popover/index.js";
import { EventLogProvider } from "./index.js";
import type { EventLogEntry } from "./index.js";

type Row = Pick<EventLogEntry, "kind" | "component" | "value" | "reason" | "scope">;

function logger() {
  const log = vi.fn<(entry: EventLogEntry) => void>();
  const rows = (): Row[] =>
    log.mock.calls.map(([e]) => ({
      kind: e.kind,
      component: e.component,
      value: e.value,
      reason: e.reason,
      scope: e.scope,
    }));
  return { log, rows };
}

const fact = (
  component: string,
  value: boolean,
  reason: Row["reason"],
  scope: readonly string[] = [],
): Row => ({ kind: "fact", component, value, reason, scope });

const byId = (id: string) => screen.getByTestId(id);
const shown = (id: string) => byId(id).matches(":popover-open");

describe("a boundary hiding the popup (conventions 16.6 item 6)", () => {
  function Boundary({
    kind,
    log,
  }: {
    kind: "Popover" | "Dialog";
    log: (e: EventLogEntry) => void;
  }) {
    const [visible, setVisible] = useState(true);
    return (
      <EventLogProvider onEvent={log}>
        <button type="button" data-testid="toggle-boundary" onClick={() => setVisible((v) => !v)}>
          Boundary
        </button>
        <Activity mode={visible ? "visible" : "hidden"}>
          {kind === "Popover" ? (
            <Popover.Root>
              <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="popup" aria-label="Filters">
                Content
              </Popover.Popup>
            </Popover.Root>
          ) : (
            <Dialog.Root>
              <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
              <Dialog.Popup data-testid="popup" aria-label="Edit">
                Content
              </Dialog.Popup>
            </Dialog.Root>
          )}
        </Activity>
      </EventLogProvider>
    );
  }

  for (const kind of ["Popover", "Dialog"] as const) {
    it(`${kind}: open, hidden by an <Activity>, shown, opened again: [true, false, true]`, async () => {
      const user = setupUser();
      const { log, rows } = logger();
      render(<Boundary kind={kind} log={log} />);
      const isOpen = () =>
        kind === "Popover" ? shown("popup") : (byId("popup") as HTMLDialogElement).open;
      await user.click(byId("trigger"));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      // A modal dialog makes the page inert: hide the boundary from a script.
      await act(async () => byId("toggle-boundary").click());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(rows()).toEqual([fact(kind, true, "activate"), fact(kind, false, "dismiss")]);
      await act(async () => byId("toggle-boundary").click());
      await flushTasks(3);
      await user.click(byId("trigger"));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(rows()).toEqual([
        fact(kind, true, "activate"),
        fact(kind, false, "dismiss"),
        fact(kind, true, "activate"),
      ]);
    });
  }
});

describe("a plain Close part", () => {
  it("Popover.Close without action: one fact (false, 'activate')", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Popover.Root>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            <Popover.Close data-testid="close">Done</Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      </EventLogProvider>,
    );
    await user.click(byId("trigger"));
    await flushTasks(2);
    await user.click(byId("close"));
    await flushTasks(2);
    expect(shown("popup")).toBe(false);
    expect(rows()).toEqual([fact("Popover", true, "activate"), fact("Popover", false, "activate")]);
  });
});

describe("a Close part with action", () => {
  it("Popover.Close: one fact (false, 'activate') after the action settled", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    const d = deferred();
    render(
      <EventLogProvider onEvent={log}>
        <Popover.Root>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            <Popover.Close data-testid="close" action={() => d.promise}>
              Apply
            </Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      </EventLogProvider>,
    );
    await user.click(byId("trigger"));
    await flushTasks(2);
    await user.click(byId("close"));
    await flushTasks(2);
    expect(shown("popup")).toBe(true);
    expect(rows()).toEqual([fact("Popover", true, "activate")]);
    await act(async () => d.resolve());
    await flushTasks(2);
    expect(shown("popup")).toBe(false);
    expect(rows()).toEqual([fact("Popover", true, "activate"), fact("Popover", false, "activate")]);
  });

  it("Dialog.Close: one fact (false, 'activate') after the action settled", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    const d = deferred();
    render(
      <EventLogProvider onEvent={log}>
        <Dialog.Root>
          <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="popup" aria-label="Edit">
            <Dialog.Close data-testid="close" action={() => d.promise}>
              Save
            </Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      </EventLogProvider>,
    );
    await user.click(byId("trigger"));
    await flushTasks(2);
    await user.click(byId("close"));
    await act(async () => d.resolve());
    await flushTasks(2);
    expect((byId("popup") as HTMLDialogElement).open).toBe(false);
    expect(rows()).toEqual([fact("Dialog", true, "activate"), fact("Dialog", false, "activate")]);
  });
});

describe("the consumer's own invokers", () => {
  it("a popovertarget button and a commandfor button: opens and closes are 'activate'", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Popover.Root>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            Content
          </Popover.Popup>
        </Popover.Root>
        <button type="button" data-testid="target">
          Toggle
        </button>
        <button type="button" data-testid="command" command="toggle-popover">
          Toggle
        </button>
      </EventLogProvider>,
    );
    // The popup's id is the Root's: point the consumer's buttons at it.
    byId("target").setAttribute("popovertarget", byId("popup").id);
    byId("command").setAttribute("commandfor", byId("popup").id);
    for (const id of ["target", "target", "command", "command"]) {
      await user.click(byId(id));
      await flushTasks(2);
    }
    expect(rows()).toEqual([
      fact("Popover", true, "activate"),
      fact("Popover", false, "activate"),
      fact("Popover", true, "activate"),
      fact("Popover", false, "activate"),
    ]);
  });

  it("a Dialog: a commandfor close button is 'activate', requestClose() is 'dismiss'", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Dialog.Root>
          <Dialog.Popup data-testid="popup" aria-label="Edit">
            <button type="button" data-testid="mine" command="close">
              Done
            </button>
          </Dialog.Popup>
        </Dialog.Root>
        <button type="button" data-testid="open" command="show-modal">
          Open
        </button>
      </EventLogProvider>,
    );
    byId("mine").setAttribute("commandfor", byId("popup").id);
    byId("open").setAttribute("commandfor", byId("popup").id);
    await user.click(byId("open"));
    await flushTasks(2);
    await user.click(byId("mine"));
    await flushTasks(2);
    await user.click(byId("open"));
    await flushTasks(2);
    await act(async () => (byId("popup") as HTMLDialogElement).requestClose());
    await flushTasks(2);
    expect(rows()).toEqual([
      fact("Dialog", true, "activate"),
      fact("Dialog", false, "activate"),
      fact("Dialog", true, "activate"),
      fact("Dialog", false, "dismiss"),
    ]);
  });

  it("Dialog.Form: a cancelled submit leaves no intent, a later close is 'dismiss'", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Dialog.Root>
          <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="popup" aria-label="Edit">
            <Dialog.Form onSubmit={(event) => event.preventDefault()}>
              <button type="submit" data-testid="submit">
                Save
              </button>
            </Dialog.Form>
          </Dialog.Popup>
        </Dialog.Root>
      </EventLogProvider>,
    );
    await user.click(byId("trigger"));
    await flushTasks(2);
    await user.click(byId("submit"));
    await flushTasks(2);
    expect((byId("popup") as HTMLDialogElement).open).toBe(true);
    await act(async () => (byId("popup") as HTMLDialogElement).close());
    await flushTasks(2);
    expect(rows()).toEqual([fact("Dialog", true, "activate"), fact("Dialog", false, "dismiss")]);
  });
});

describe("NavigationMenu", () => {
  it("a followed Link closes the panel: one fact (false, 'activate')", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <NavigationMenu.Root aria-label="Main">
          <NavigationMenu.List>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger data-testid="trigger">Products</NavigationMenu.Trigger>
              <NavigationMenu.Popup data-testid="popup">
                <NavigationMenu.Link data-testid="link" href="#analytics">
                  Analytics
                </NavigationMenu.Link>
              </NavigationMenu.Popup>
            </NavigationMenu.Item>
          </NavigationMenu.List>
        </NavigationMenu.Root>
      </EventLogProvider>,
    );
    await user.click(byId("trigger"));
    await flushTasks(2);
    await user.click(byId("link"));
    await flushTasks(2);
    history.replaceState(null, "", location.pathname + location.search);
    expect(shown("popup")).toBe(false);
    expect(rows()).toEqual([
      fact("NavigationMenu", true, "activate"),
      fact("NavigationMenu", false, "activate"),
    ]);
  });
});

describe("nested popups", () => {
  it("each Root logs its own popup, in its own scope; the outer close logs the inner close first", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <EventLogProvider id="outer">
          <Popover.Root>
            <Popover.Trigger data-testid="outer-trigger">Outer</Popover.Trigger>
            <Popover.Popup data-testid="outer" aria-label="Outer">
              <EventLogProvider id="inner">
                <Popover.Root>
                  <Popover.Trigger data-testid="inner-trigger">Inner</Popover.Trigger>
                  <Popover.Popup data-testid="inner" aria-label="Inner">
                    Inner content
                  </Popover.Popup>
                </Popover.Root>
              </EventLogProvider>
            </Popover.Popup>
          </Popover.Root>
        </EventLogProvider>
      </EventLogProvider>,
    );
    await user.click(byId("outer-trigger"));
    await flushTasks(2);
    await user.click(byId("inner-trigger"));
    await flushTasks(2);
    expect(rows()).toEqual([
      fact("Popover", true, "activate", ["outer"]),
      fact("Popover", true, "activate", ["outer", "inner"]),
    ]);
    log.mockClear();
    await act(async () => byId("outer").hidePopover());
    await flushTasks(2);
    expect(rows()).toEqual([
      fact("Popover", false, "dismiss", ["outer", "inner"]),
      fact("Popover", false, "dismiss", ["outer"]),
    ]);
  });

  it("a JS-free Popover inside a JS-free Dialog: each logs its own", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Dialog.Root>
          <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="dialog" aria-label="Edit">
            <EventLogProvider id="inner">
              <Popover.Root>
                <Popover.Trigger data-testid="inner-trigger">Inner</Popover.Trigger>
                <Popover.Popup data-testid="inner" aria-label="Inner">
                  Inner content
                </Popover.Popup>
              </Popover.Root>
            </EventLogProvider>
          </Dialog.Popup>
        </Dialog.Root>
      </EventLogProvider>,
    );
    await user.click(byId("trigger"));
    await flushTasks(2);
    await user.click(byId("inner-trigger"));
    await flushTasks(2);
    await act(async () => byId("inner").hidePopover());
    await flushTasks(2);
    expect(rows()).toEqual([
      fact("Dialog", true, "activate"),
      fact("Popover", true, "activate", ["inner"]),
      fact("Popover", false, "dismiss", ["inner"]),
    ]);
  });

  it("a JS-free Popover hidden with a library Popover that closes: one 'dismiss' fact", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Popover.Root defaultOpen>
          <Popover.Trigger data-testid="outer-trigger">Outer</Popover.Trigger>
          <Popover.Popup data-testid="outer" aria-label="Outer">
            <EventLogProvider id="inner">
              <Popover.Root>
                <Popover.Trigger data-testid="inner-trigger">Inner</Popover.Trigger>
                <Popover.Popup data-testid="inner" aria-label="Inner">
                  Inner content
                </Popover.Popup>
              </Popover.Root>
            </EventLogProvider>
          </Popover.Popup>
        </Popover.Root>
      </EventLogProvider>,
    );
    await flushTasks(2);
    await user.click(byId("inner-trigger"));
    await flushTasks(2);
    log.mockClear();
    await user.click(byId("outer-trigger"));
    await flushTasks(2);
    expect(shown("outer")).toBe(false);
    expect(rows().filter((r) => r.scope.length > 0)).toEqual([
      fact("Popover", false, "dismiss", ["inner"]),
    ]);
  });
});

describe("listeners and the provider", () => {
  it("the DOM state, not the event's newState: a popover hidden before the log hears its open logs nothing", async () => {
    const { log } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Popover.Root>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            Content
          </Popover.Popup>
        </Popover.Root>
      </EventLogProvider>,
    );
    const popup = byId("popup");
    // A capturing listener of the consumer's runs before the Popup's own and hides it again.
    const hideOnOpen = (event: Event) => {
      if ((event as ToggleEvent).newState === "open" && event.target === popup) popup.hidePopover();
    };
    document.addEventListener("toggle", hideOnOpen, true);
    try {
      await act(async () => popup.showPopover());
      await flushTasks(3);
    } finally {
      document.removeEventListener("toggle", hideOnOpen, true);
    }
    expect(shown("popup")).toBe(false);
    expect(log).not.toHaveBeenCalled();
  });

  it("after unmount the element's events are not heard", async () => {
    const { log } = logger();
    const { unmount } = render(
      <EventLogProvider onEvent={log}>
        <Popover.Root>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            Content
          </Popover.Popup>
        </Popover.Root>
      </EventLogProvider>,
    );
    const popup = byId("popup");
    unmount();
    // The detached element, put back by hand: the ref's cleanup removed the log's listeners.
    document.body.append(popup);
    await act(async () => popup.showPopover());
    await flushTasks(2);
    await act(async () => popup.hidePopover());
    await flushTasks(2);
    popup.remove();
    expect(log).not.toHaveBeenCalled();
  });

  it("a provider whose id changes: the next entry has the new scope, no listener re-attached", async () => {
    const user = setupUser();
    const { log } = logger();
    let setId: (id: string) => void = () => {};
    function App() {
      const [id, set] = useState("a");
      setId = set;
      return (
        <EventLogProvider onEvent={log}>
          <EventLogProvider id={id}>
            <Popover.Root>
              <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="popup" aria-label="Filters">
                Content
              </Popover.Popup>
            </Popover.Root>
          </EventLogProvider>
        </EventLogProvider>
      );
    }
    render(<App />);
    const add = vi.spyOn(HTMLElement.prototype, "addEventListener");
    act(() => setId("b"));
    expect(add.mock.contexts.filter((context) => context === byId("popup"))).toEqual([]);
    await user.click(byId("trigger"));
    await flushTasks(2);
    expect(log.mock.calls.map(([e]) => e.scope)).toEqual([["b"]]);
  });
});
