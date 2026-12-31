// Conventions 2.3: what the library writes itself once an async action has settled (an uncontrolled
// value or open state) does not wait for another pending library action. With nothing else pending it
// is written in a transition, as the shared suites check.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, Suspense, use, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Accordion } from "../accordion/index.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Tabs } from "../tabs/index.js";
import { deferred, flushTasks } from "./helpers.js";
import type { Deferred } from "./helpers.js";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

interface Call {
  readonly next: unknown;
  readonly answer: Deferred<void>;
}

/** Renders `ui` next to a Button that saves until `end()`. */
function setup(ui: (action: (next: unknown) => Promise<void>) => ReactNode) {
  const save = deferred();
  const calls: Call[] = [];
  render(
    <ActionErrorProvider onError={() => {}}>
      <Button action={() => save.promise}>Save</Button>
      {ui((next) => {
        const answer = deferred();
        calls.push({ next, answer });
        return answer.promise;
      })}
    </ActionErrorProvider>,
  );
  const settle = async (run: () => void) => {
    await act(async () => run());
    await flushTasks(2);
  };
  return {
    calls,
    save,
    settle,
    start: () => settle(() => void fireEvent.click(screen.getByText("Save"))),
    end: () => settle(() => save.resolve()),
    click: (name: string) => settle(() => void fireEvent.click(screen.getByText(name))),
    saving: () => screen.getByText("Save").hasAttribute("data-pending"),
  };
}

const tabs = (action: (next: unknown) => Promise<void>, panel = (v: string): ReactNode => v) => (
  <Tabs.Root defaultValue="a" valueChangeAction={action}>
    <Tabs.List aria-label="T">
      {["a", "b", "c"].map((v) => (
        <Tabs.Tab key={v} value={v}>{`Tab ${v}`}</Tabs.Tab>
      ))}
    </Tabs.List>
    {["a", "b", "c"].map((v) => (
      <Tabs.Panel key={v} value={v} data-testid={`panel-${v}`}>
        {panel(v)}
      </Tabs.Panel>
    ))}
  </Tabs.Root>
);
const panel = () =>
  ["a", "b", "c"].filter((v) => {
    const element = screen.queryByTestId(`panel-${v}`);
    // A panel that was shown before stays mounted with `display: none` (tabs.md 5.1).
    return element !== null && getComputedStyle(element).display !== "none";
  });

describe("a value whose async action has settled, while a Button saves", () => {
  it.each(["before", "after"] as const)("the save started %s the change", async (when) => {
    const app = setup((action) => tabs(action));
    if (when === "before") await app.start();
    await app.click("Tab b");
    if (when === "after") await app.start();
    expect(panel()).toEqual(["a"]);
    await app.settle(() => app.calls[0]!.answer.resolve());
    expect(app.saving()).toBe(true);
    expect(panel()).toEqual(["b"]);
    await app.end();
    expect(panel()).toEqual(["b"]);
    expect(document.querySelector("[data-pending]")).toBeNull();
  });

  it("a newer change of the same owner waits: the answer in between is never shown", async () => {
    const app = setup((action) => tabs(action));
    await app.start();
    await app.click("Tab b");
    await app.click("Tab c");
    await app.settle(() => app.calls[0]!.answer.resolve());
    expect(app.calls.map(({ next }) => next)).toEqual(["b", "c"]);
    expect(panel()).toEqual(["a"]);
    await app.settle(() => app.calls[1]!.answer.resolve());
    expect(app.saving()).toBe(true);
    expect(panel()).toEqual(["c"]);
    // The write of "b", held until now, does not come back over it.
    await app.end();
    expect(panel()).toEqual(["c"]);
    expect(screen.getByText("Tab c")).toHaveAttribute("aria-selected", "true");
  });

  it("a newer change of a set waits: every change is in the value, also when the save ends", async () => {
    const app = setup((action) => (
      <Accordion.Root defaultValue={[]} valueChangeAction={action}>
        {["x", "y", "z"].map((v) => (
          <Accordion.Item key={v} value={v} data-testid={v}>
            <Accordion.Trigger>{`Section ${v}`}</Accordion.Trigger>
            <Accordion.Panel>text</Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    ));
    const open = () => ["x", "y", "z"].filter((v) => screen.getByTestId(v).hasAttribute("open"));
    await app.start();
    for (const v of ["x", "y", "z"]) await app.click(`Section ${v}`);
    for (const i of [0, 1]) {
      await app.settle(() => app.calls[i]!.answer.resolve());
      expect(open()).toEqual([]);
    }
    await app.settle(() => app.calls[2]!.answer.resolve());
    expect(app.calls.map(({ next }) => next)).toEqual([["x"], ["x", "y"], ["x", "y", "z"]]);
    expect(app.saving()).toBe(true);
    expect(open()).toEqual(["x", "y", "z"]);
    await app.end();
    expect(open()).toEqual(["x", "y", "z"]);
  });

  it("the newer change fails: what the one before it did is shown at once", async () => {
    const app = setup((action) => tabs(action));
    await app.start();
    await app.click("Tab b");
    await app.click("Tab c");
    await app.settle(() => app.calls[0]!.answer.resolve());
    await app.settle(() => app.calls[1]!.answer.reject(new Error("offline")));
    expect(app.saving()).toBe(true);
    expect(screen.getByText("Tab b")).toHaveAttribute("aria-selected", "true");
    expect(panel()).toEqual(["b"]);
    await app.end();
    expect(panel()).toEqual(["b"]);
  });

  it("the save and the change settle in the same task", async () => {
    const app = setup((action) => tabs(action));
    await app.start();
    await app.click("Tab b");
    await app.settle(() => {
      app.calls[0]!.answer.resolve();
      app.save.resolve();
    });
    expect(panel()).toEqual(["b"]);
    expect(document.querySelector("[data-pending]")).toBeNull();
  });

  it("two owners settle in the same task", async () => {
    const app = setup((action) => (
      <>
        {tabs(action)}
        <Accordion.Root defaultValue={[]} valueChangeAction={action}>
          <Accordion.Item value="x">
            <Accordion.Trigger>Section</Accordion.Trigger>
            <Accordion.Panel>text</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>
      </>
    ));
    await app.start();
    await app.click("Tab b");
    await app.click("Section");
    await app.settle(() => {
      for (const { answer } of app.calls) answer.resolve();
    });
    expect(app.saving()).toBe(true);
    expect(panel()).toEqual(["b"]);
    expect(document.querySelector("details")).toHaveAttribute("open");
    await app.end();
  });

  it("content of the new panel that loads: the old panel stays, without a fallback", async () => {
    const page = deferred<string>();
    const Page = () => use(page.promise);
    const app = setup((action) => (
      <Suspense fallback={<i data-testid="fallback" />}>
        {tabs(action, (v) => (v === "b" ? <Page /> : v))}
      </Suspense>
    ));
    await app.start();
    await app.click("Tab b");
    await app.settle(() => app.calls[0]!.answer.resolve());
    expect(screen.queryByTestId("fallback")).toBeNull();
    expect(panel()).toEqual(["a"]);
    await app.settle(() => page.resolve("loaded"));
    expect(app.saving()).toBe(true);
    expect(panel()).toEqual(["b"]);
    await app.end();
  });
});

it("an uncontrolled Dialog opens and closes after its own action, while a Button saves", async () => {
  const app = setup((action) => (
    <Dialog.Root defaultOpen={false} openChangeAction={action}>
      <Dialog.Trigger>Edit</Dialog.Trigger>
      <Dialog.Popup data-testid="popup">
        <Dialog.Title>Title</Dialog.Title>
        <Dialog.Close>Done</Dialog.Close>
      </Dialog.Popup>
    </Dialog.Root>
  ));
  const open = () => (screen.getByTestId("popup") as HTMLDialogElement).open;
  await app.start();
  await app.click("Edit");
  expect(open()).toBe(false);
  await app.settle(() => app.calls[0]!.answer.resolve());
  expect(open()).toBe(true);
  await app.click("Done");
  expect(open()).toBe(true);
  await app.settle(() => app.calls[1]!.answer.resolve());
  expect(app.saving()).toBe(true);
  expect(open()).toBe(false);
  await app.end();
  expect(open()).toBe(false);
  expect(app.calls.map(({ next }) => next)).toEqual([true, false]);
});

it("no commit shows the old value between the optimistic value and the written one", async () => {
  const seen: string[] = [];
  function Watch({ selected }: { selected: boolean }) {
    seen.push(selected ? "b" : "other");
    return null;
  }
  const app = setup((action) => (
    <Tabs.Root defaultValue="a" valueChangeAction={action}>
      <Tabs.List aria-label="T">
        <Tabs.Tab value="a">Tab a</Tabs.Tab>
        <Tabs.Tab
          value="b"
          render={(props, state) => (
            <button {...props}>
              Tab b<Watch selected={state.selected} />
            </button>
          )}
        />
      </Tabs.List>
    </Tabs.Root>
  ));
  await app.start();
  await app.click("Tab b");
  seen.length = 0;
  await app.settle(() => app.calls[0]!.answer.resolve());
  await app.end();
  expect(seen).not.toContain("other");
});

it("a transition of the app that is loading does not lose the write", async () => {
  const page = deferred<string>();
  const Page = () => use(page.promise);
  let load!: () => void;
  function Loading() {
    const [on, setOn] = useState(false);
    load = () => startTransition(() => setOn(true));
    return <Suspense fallback="…">{on ? <Page /> : "empty"}</Suspense>;
  }
  const app = setup((action) => (
    <>
      <Loading />
      {tabs(action)}
    </>
  ));
  await app.start();
  await app.click("Tab b");
  await app.settle(() => load());
  await app.settle(() => app.calls[0]!.answer.resolve());
  expect(panel()).toEqual(["b"]);
  await app.settle(() => page.resolve("loaded"));
  await app.end();
  expect(panel()).toEqual(["b"]);
});
