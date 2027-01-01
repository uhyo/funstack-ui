// Conventions 2.3, "A request that is not answered yet", with a real router and a real held save:
// FUNSTACK Router renders a navigation in a transition, which React holds while the save is
// pending. `held-request.test.tsx` has the other parents. Also `addTransitionType` in an action that is
// called in the event (conventions 2.3, "What differs").
import { Router, route, useSearchParams } from "@funstack/router";
import { render, screen } from "@testing-library/react";
import { addTransitionType, startTransition, useState, ViewTransition } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaveActEnvironment, onCleanup, sleep } from "../../__tests__/browser-helpers.js";
import { Button } from "../../button/index.js";
import { CheckboxGroup } from "../../checkbox-group/index.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
import { Tabs } from "../../tabs/index.js";
import { Toggle } from "../../toggle/index.js";
import { byKind } from "../../__tests__/by-kind.js";

let endSave: () => void = () => {};
beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

function Save() {
  return (
    <Button
      data-testid="save"
      action={() =>
        new Promise<void>((resolve) => {
          endSave = resolve;
        })
      }
    >
      Save
    </Button>
  );
}

const $ = (id: string) => screen.getByTestId(id);
const pending = (id: string) => $(id).hasAttribute("data-pending");

/** Renders `Page` under the router at the test page's own address. */
async function open(Page: () => ReactNode): Promise<void> {
  leaveActEnvironment();
  const address = location.href;
  onCleanup(async () => {
    endSave();
    await sleep(50);
    history.replaceState(null, "", address);
  });
  render(<Router routes={[route({ path: "/*", component: Page })]} />);
  await vi.waitFor(() => $("save"));
  await sleep(50);
  $("save").click();
  await vi.waitFor(() => expect(pending("save")).toBe(true));
}

/** A query parameter as controlled state. */
function useParam(name: string): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams();
  return [
    params.get(name) ?? "",
    (value) =>
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set(name, value);
        return next;
      }),
  ];
}
const inUrl = (name: string) => new URLSearchParams(location.search).get(name) ?? "";

describe("a controlled owner in the URL, during a save", () => {
  it("Tabs: the tab shows selected and pending at once, the panel follows after the save", async () => {
    await open(function Page() {
      const [tab, setTab] = useParam("tab");
      return (
        <>
          <Save />
          <Tabs.Root value={tab || "a"} valueChangeAction={(next) => setTab(next ?? "")}>
            <Tabs.List aria-label="T">
              {["a", "b", "c"].map((name) => (
                <Tabs.Tab key={name} value={name} data-testid={name}>
                  {name}
                </Tabs.Tab>
              ))}
            </Tabs.List>
            <Tabs.Panel value={tab || "a"} data-testid="panel">
              Panel {tab || "a"}
            </Tabs.Panel>
          </Tabs.Root>
        </>
      );
    });
    for (const name of ["c", "b"]) {
      $(name).click();
      await sleep(80);
      expect(inUrl("tab")).toBe(name);
      expect($(name)).toHaveAttribute("aria-selected", "true");
      expect(pending(name)).toBe(true);
    }
    expect(pending("save")).toBe(true);
    endSave();
    await vi.waitFor(() => expect($("panel")).toHaveTextContent("Panel b"));
    expect($("b")).toHaveAttribute("aria-selected", "true");
    await vi.waitFor(() => expect(pending("b")).toBe(false));
  });

  it("Toggle: a second click asks for the opposite", async () => {
    const called = vi.fn();
    await open(function Page() {
      const [on, setOn] = useParam("on");
      return (
        <>
          <Save />
          <Toggle
            data-testid="toggle"
            pressed={on === "true"}
            pressedChangeAction={(next) => {
              called(next);
              setOn(String(next));
            }}
          >
            Bold
          </Toggle>
        </>
      );
    });
    for (const next of [true, false]) {
      $("toggle").click();
      await sleep(80);
      expect($("toggle")).toHaveAttribute("aria-pressed", String(next));
      // Pressed and released again, it shows the value that the URL still has.
      expect(pending("toggle")).toBe(next);
    }
    expect(called.mock.calls).toEqual([[true], [false]]);
    endSave();
    await vi.waitFor(() => expect(pending("toggle")).toBe(false));
    expect($("toggle")).toHaveAttribute("aria-pressed", "false");
    expect(inUrl("on")).toBe("false");
  });

  it("CheckboxGroup: two boxes, both in the URL at the end", async () => {
    await open(function Page() {
      const [tags, setTags] = useParam("tags");
      return (
        <>
          <Save />
          <CheckboxGroup.Root
            aria-label="Tags"
            data-testid="group"
            value={tags === "" ? [] : tags.split("-")}
            valueChangeAction={(next) => setTags(next.join("-"))}
          >
            <CheckboxGroup.Item value="x" data-testid="x" aria-label="X" />
            <CheckboxGroup.Item value="y" data-testid="y" aria-label="Y" />
          </CheckboxGroup.Root>
        </>
      );
    });
    $("x").click();
    await sleep(80);
    expect($("x")).toBeChecked();
    $("y").click();
    await sleep(80);
    expect($("x")).toBeChecked();
    expect($("y")).toBeChecked();
    expect(pending("group")).toBe(true);
    endSave();
    await vi.waitFor(() => expect(pending("group")).toBe(false));
    expect($("x")).toBeChecked();
    expect($("y")).toBeChecked();
    expect(inUrl("tags")).toBe("x-y");
  });

  it("Dialog and Menu: the Trigger shows the open that waits; an item's navigation closes the menu once", async () => {
    const asked = vi.fn();
    await open(function Page() {
      const [dialog, setDialog] = useParam("dialog");
      const [menu, setMenu] = useState(false);
      return (
        <>
          <Save />
          <Dialog.Root
            open={dialog === "true"}

            openChangeAction={byKind(
              (next) => setDialog(String(next)),
              (next) => setDialog(String(next)),
            )}
          >
            <Dialog.Trigger data-testid="edit">Edit</Dialog.Trigger>
            <Dialog.Popup data-testid="popup">
              <Dialog.Title>Edit</Dialog.Title>
            </Dialog.Popup>
          </Dialog.Root>
          <Menu.Root
            open={menu}

            openChangeAction={byKind((next) => {
              asked(next);
              setMenu(next);
            }, setMenu)}
          >
            <Menu.Trigger data-testid="actions">Actions</Menu.Trigger>
            <Menu.Popup data-testid="menu">
              <Menu.Item data-testid="item" action={() => setDialog("true")}>
                Edit
              </Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </>
      );
    });
    $("actions").click();
    await vi.waitFor(() => expect($("menu").matches(":popover-open")).toBe(true));
    await sleep(50);
    asked.mockClear();
    $("item").click();
    await vi.waitFor(() => expect($("menu").matches(":popover-open")).toBe(false));
    expect(asked.mock.calls).toEqual([[false]]);
    expect(inUrl("dialog")).toBe("true");
    $("edit").click();
    await sleep(80);
    expect($("edit")).toHaveAttribute("data-open", "");
    expect(pending("edit")).toBe(true);
    expect(pending("save")).toBe(true);
    endSave();
    await vi.waitFor(() => expect($("popup").matches("[open]")).toBe(true));
    await vi.waitFor(() => expect(pending("edit")).toBe(false));
  });
});

describe("addTransitionType in an action that is called in the event", () => {
  // React keeps the type while an async action is pending: it is on the deferred commit that
  // follows the action, and any later transition queues it again (react-dom 19.3.1).
  it("the type is on the content's deferred commit, and on the save's commit after a later transition", async () => {
    leaveActEnvironment();
    const seen: string[][] = [];
    onCleanup(() => endSave());
    function Page() {
      const [on, setOn] = useState(false);
      const [count, setCount] = useState(0);
      return (
        <>
          <Save />
          <button
            type="button"
            data-testid="later"
            onClick={() => startTransition(() => setCount((n) => n + 1))}
          >
            {count}
          </button>
          <Tabs.Root
            value={on ? "b" : "a"}
            valueChangeAction={() => {
              addTransitionType("nav-back");
              setOn(true);
            }}
          >
            <Tabs.List aria-label="T">
              <Tabs.Tab value="a">a</Tabs.Tab>
              <Tabs.Tab value="b" data-testid="b">
                b
              </Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="a" transition="auto">
              A
            </Tabs.Panel>
            <Tabs.Panel value="b" transition="auto">
              B
            </Tabs.Panel>
          </Tabs.Root>
        </>
      );
    }
    const start = document.startViewTransition.bind(document);
    const spy = vi.spyOn(document, "startViewTransition").mockImplementation((arg) => {
      seen.push([...((arg as { types?: Iterable<string> }).types ?? [])]);
      return start(arg);
    });
    render(
      <ViewTransition>
        <div>
          <Page />
        </div>
      </ViewTransition>,
    );
    await sleep(50);
    $("save").click();
    await vi.waitFor(() => expect(pending("save")).toBe(true));
    seen.length = 0;
    $("b").click();
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0));
    expect(pending("save")).toBe(true);
    expect(seen[0]).toContain("nav-back");
    await sleep(500);
    $("later").click();
    await sleep(100);
    const before = seen.length;
    endSave();
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(before));
    expect(seen.at(-1)).toContain("nav-back");
    spy.mockRestore();
  });
});
