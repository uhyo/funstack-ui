// `data-pending` is about the control's own work (conventions 2.3 item 5), frame by frame: the CSS of
// the docs that dims the old panel does not dim the new one while a Button saves; and the end of a
// Button's own action still animates then.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { Button } from "../button/index.js";
import { Tabs } from "../tabs/index.js";
import { leaveActEnvironment, sleep, spyViewTransitions } from "./browser-helpers.js";
import { onCleanup } from "./cleanups.js";
import { deferred } from "./helpers.js";

it.each(["uncontrolled", "controlled"] as const)("Tabs, %s", async (mode) => {
  onCleanup(leaveActEnvironment());
  const save = deferred();
  function App() {
    const [value, setValue] = useState<string | null>("a");
    const props =
      mode === "controlled"
        ? {
            value,
            valueChangeAction: async (next: string | null) => {
              await sleep(300);
              setValue(next);
            },
          }
        : { defaultValue: "a", valueChangeAction: () => sleep(300) };
    return (
      <>
        <style>{".tabs[data-pending] .panel { opacity: 0.6; }"}</style>
        <Button action={() => save.promise}>Save</Button>
        <Tabs.Root className="tabs" {...props}>
          <Tabs.List aria-label="T">
            <Tabs.Tab value="a">Tab a</Tabs.Tab>
            <Tabs.Tab value="b">Tab b</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel className="panel" value="a" data-testid="a">
            A
          </Tabs.Panel>
          <Tabs.Panel className="panel" value="b" data-testid="b">
            B
          </Tabs.Panel>
        </Tabs.Root>
      </>
    );
  }
  render(<App />);
  await sleep(50);
  screen.getByText("Save").click();
  await sleep(20);
  const frames: string[] = [];
  screen.getByText("Tab b").click();
  let watching = true;
  const watch = () => {
    const panel = ["a", "b"].find((v) => screen.queryByTestId(v)?.checkVisibility() === true);
    const opacity = panel === undefined ? "" : getComputedStyle(screen.getByTestId(panel)).opacity;
    const now = `${panel} ${opacity}`;
    if (frames.at(-1) !== now) frames.push(now);
    if (watching) requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  await vi.waitFor(() => expect(screen.queryByTestId("b")?.checkVisibility()).toBe(true));
  await sleep(200);
  expect(screen.getByText("Save")).toHaveAttribute("data-pending");
  save.resolve();
  await sleep(100);
  watching = false;
  expect(frames).toEqual(["a 0.6", "b 1"]);
});

it.each([false, true])("a Button with a transition, another one saving: %s", async (busy) => {
  onCleanup(leaveActEnvironment());
  const save = deferred();
  const own = deferred();
  render(
    <>
      <Button action={() => save.promise}>Save</Button>
      <Button transition="fade" action={() => own.promise}>
        {({ pending }) => (pending ? "Sending" : "Send")}
      </Button>
    </>,
  );
  await sleep(50);
  if (busy) screen.getByText("Save").click();
  await sleep(20);
  screen.getByText("Send").click();
  await vi.waitFor(() => screen.getByText("Sending"));
  await sleep(100);
  const types: string[][] = [];
  const spy = spyViewTransitions((arg) =>
    types.push([...((arg as { types?: Iterable<string> } | undefined)?.types ?? [])]),
  );
  onCleanup(() => spy.restore());
  own.resolve();
  await vi.waitFor(() => screen.getByText("Send"));
  await sleep(200);
  expect(types).toHaveLength(1);
  expect(types[0]).toContain("fsui-button");
  if (busy) expect(screen.getByText("Save")).toHaveAttribute("data-pending");
  save.resolve();
  await sleep(200);
  expect(types).toHaveLength(1);
});
