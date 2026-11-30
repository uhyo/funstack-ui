// SPIKE #206 S1, the leak case: a second dispatch before the first commit. Urgent path versus the
// awaited path (an async valueChangeAction that resolves at once), with several gaps.
import { render, screen } from "@testing-library/react";
import { server } from "vitest/browser";
import { expect, it } from "vitest";
import { leaveActEnvironment, sleep, spyViewTransitions } from "../__tests__/browser-helpers.js";
import { Tabs } from "../tabs/index.js";

function TwoTabs({ awaited }: { awaited: boolean }) {
  return (
    <>
      {(["x", "y"] as const).map((id) => (
        <Tabs.Root
          key={id}
          defaultValue="a"
          valueChangeAction={awaited ? async () => {} : undefined}
        >
          <Tabs.List>
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b" data-testid={`tab-${id}`}>
              B
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a" transition="probe-a">
            <span>{id} a</span>
          </Tabs.Panel>
          <Tabs.Panel value="b" transition="probe-b">
            <span data-testid={`panel-${id}-b`}>{id} b</span>
          </Tabs.Panel>
        </Tabs.Root>
      ))}
    </>
  );
}

const gaps: Record<string, () => Promise<void>> = {
  microtask: () => Promise.resolve(),
  timeout0: () => sleep(0),
  frame: () => new Promise((r) => requestAnimationFrame(() => r(undefined))),
  "50ms": () => sleep(50),
};

it("S1b", async () => {
  leaveActEnvironment();
  const rows: string[] = [];
  for (const awaited of [false, true]) {
    for (const [gap, wait] of Object.entries(gaps)) {
      const view = render(<TwoTabs awaited={awaited} />);
      await sleep(50);
      const calls: string[] = [];
      const spy = spyViewTransitions((arg) => {
        const types =
          typeof arg === "object" && arg !== null && "types" in arg && arg.types
            ? [...arg.types]
            : [];
        const x = types.filter((t) => t.startsWith("fsui-i-")).length;
        calls.push(`[${types.filter((t) => !t.startsWith("fsui-i-")).join(",")} +${x}inst]`);
      });
      screen.getByTestId("tab-x").click();
      await wait();
      screen.getByTestId("tab-y").click();
      await sleep(600);
      rows.push(
        `${server.browser} ${awaited ? "awaited" : "urgent"} gap=${gap}: ${calls.join(" ")}`,
      );
      spy.restore();
      view.unmount();
    }
  }
  expect.fail("S1B\n" + rows.join("\n"));
}, 60_000);
