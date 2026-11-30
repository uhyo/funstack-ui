// SPIKE #206 S1, S2, S3(f) in real engines. Not part of the suite: reports through failing
// assertions on purpose; copied to memo/developer/probes-206/ with its output.
import { render, screen } from "@testing-library/react";
import { useLayoutEffect, useState, useTransition, ViewTransition } from "react";
import type { ReactNode } from "react";
import { server } from "vitest/browser";
import { expect, it } from "vitest";
import { deferred } from "../__tests__/helpers.js";
import { leaveActEnvironment, sleep, spyViewTransitions } from "../__tests__/browser-helpers.js";
import { useControllableAction } from "../internal/action/use-controllable-action.js";
import { Tabs } from "../tabs/index.js";

function Saver({ work }: { work: Promise<void> }) {
  const [pending, start] = useTransition();
  return (
    <button
      data-testid="save"
      data-pending={pending || undefined}
      onClick={() => start(() => work)}
    >
      save
    </button>
  );
}

function TwoTabs({ work }: { work: Promise<void> }) {
  return (
    <>
      <Saver work={work} />
      {(["x", "y"] as const).map((id) => (
        <Tabs.Root key={id} defaultValue="a" data-testid={`root-${id}`}>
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

type Rec = { types: string[] | null; at: string };

function record() {
  const calls: Rec[] = [];
  let phase = "idle";
  const spy = spyViewTransitions((arg) => {
    const types =
      typeof arg === "object" && arg !== null && "types" in arg && arg.types
        ? [...arg.types].map((t) => (t.startsWith("fsui-i-") ? "fsui-i-*" : t))
        : null;
    calls.push({ types, at: phase });
  });
  return {
    calls,
    phase: (p: string) => {
      phase = p;
    },
    spy,
  };
}

const waitUntil = async (check: () => boolean, ms = 3000) => {
  const start = performance.now();
  while (!check() && performance.now() - start < ms) await sleep(10);
  return Math.round(performance.now() - start);
};

it("S1 types on the deferred commit, idle and busy; one and two owners", async () => {
  leaveActEnvironment();
  const rows: string[] = [];
  for (const busy of [false, true]) {
    for (const scenario of ["one", "two-same-task", "second-before-first-deferred"] as const) {
      const work = deferred();
      const view = render(<TwoTabs work={work.promise} />);
      await sleep(50);
      const rec = record();
      if (busy) screen.getByTestId("save").click();
      await sleep(50);
      rec.phase("dispatch");
      screen.getByTestId("tab-x").click();
      if (scenario === "two-same-task") screen.getByTestId("tab-y").click();
      if (scenario === "second-before-first-deferred") {
        await Promise.resolve();
        screen.getByTestId("tab-y").click();
      }
      const shownAfter = await waitUntil(() => screen.queryByTestId("panel-x-b") !== null);
      await sleep(400);
      rec.phase("save-ends");
      work.resolve();
      await sleep(500);
      rows.push(
        `${server.browser} busy=${busy} ${scenario}: shown after ${shownAfter}ms; VT calls ${JSON.stringify(rec.calls)}`,
      );
      rec.spy.restore();
      view.unmount();
    }
  }
  expect.fail("S1\n" + rows.join("\n"));
}, 60_000);

function Owner({ animated }: { animated: boolean }) {
  const hook = useControllableAction<boolean>({
    controlled: undefined,
    defaultValue: false,
    initialValue: false,
    action: undefined,
    transitionTypes: () => ["fsui-probe"],
    animated,
    warn: { component: "Probe", prop: "value" },
  });
  return (
    <button
      data-testid="owner"
      aria-pressed={hook.optimistic}
      onClick={(e) => hook.dispatch(!hook.optimistic, { event: e.nativeEvent } as never)}
    >
      owner
    </button>
  );
}

it("S2 does a companion transition start a view transition near a consumer boundary?", async () => {
  leaveActEnvironment();
  const rows: string[] = [];
  for (const busy of [false, true]) {
    for (const animated of [true, false]) {
      const work = deferred();
      const view = render(
        <>
          <Saver work={work.promise} />
          <ViewTransition default="consumer">
            <div>
              <Owner animated={animated} />
            </div>
          </ViewTransition>
          <ViewTransition default="consumer">
            <div>static sibling</div>
          </ViewTransition>
        </>,
      );
      await sleep(50);
      const rec = record();
      if (busy) screen.getByTestId("save").click();
      await sleep(50);
      rec.phase("dispatch");
      screen.getByTestId("owner").click();
      await sleep(400);
      rec.phase("save-ends");
      work.resolve();
      await sleep(500);
      rows.push(
        `${server.browser} busy=${busy} animated=${animated}: VT calls ${JSON.stringify(rec.calls)}`,
      );
      rec.spy.restore();
      view.unmount();
    }
  }
  expect.fail("S2\n" + rows.join("\n"));
}, 60_000);

const frames: string[] = [];
function Content({ tab, filter }: { tab: string; filter: string }) {
  useLayoutEffect(() => {
    frames.push(`${Math.round(performance.now())} panel=${tab} filter=${filter}`);
  });
  return (
    <span data-testid="content">
      {tab}:{filter}
    </span>
  );
}
function ActionTabs({ work, children }: { work: Promise<void>; children?: ReactNode }) {
  const [filter, setFilter] = useState("a");
  return (
    <>
      <Saver work={work} />
      <Tabs.Root defaultValue="a" valueChangeAction={(v) => setFilter(v)}>
        <Tabs.List>
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b" data-testid="tab-b">
            B
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a">
          <Content tab="a" filter={filter} />
        </Tabs.Panel>
        <Tabs.Panel value="b">
          <Content tab="b" filter={filter} />
        </Tabs.Panel>
      </Tabs.Root>
      {children}
    </>
  );
}

it("S3(f) a synchronous action's setState and the content region (current rule)", async () => {
  leaveActEnvironment();
  const rows: string[] = [];
  for (const busy of [false, true]) {
    frames.length = 0;
    const work = deferred();
    const view = render(<ActionTabs work={work.promise} />);
    await sleep(50);
    if (busy) screen.getByTestId("save").click();
    await sleep(50);
    const t0 = Math.round(performance.now());
    frames.push(`${t0} click`);
    screen.getByTestId("tab-b").click();
    await sleep(600);
    frames.push(`${Math.round(performance.now())} save resolves`);
    work.resolve();
    await sleep(300);
    rows.push(`${server.browser} busy=${busy}: ${frames.join(" | ")}`);
    view.unmount();
  }
  expect.fail("S3F\n" + rows.join("\n"));
}, 60_000);
