// SPIKE #206 S3(f). Not part of the suite (deleted before commit; copied to memo/developer/probes-206).
// An uncontrolled Tabs whose Panel reads consumer state set in a synchronous valueChangeAction.
import { act, render, screen } from "@testing-library/react";
import { useLayoutEffect, useState, useTransition } from "react";
import { expect, it } from "vitest";
import { deferred, flushTasks } from "../__tests__/helpers.js";
import { Tabs } from "../tabs/index.js";

const log: string[] = [];

function Content({ tab, filter }: { tab: string; filter: string }) {
  useLayoutEffect(() => {
    log.push(`panel=${tab} filter=${filter}`);
  });
  return (
    <span data-testid="content">
      {tab}:{filter}
    </span>
  );
}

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

function App({ work }: { work: Promise<void> }) {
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
    </>
  );
}

for (const busy of [false, true]) {
  it(`S3(f) busy=${busy}`, async () => {
    log.length = 0;
    const work = deferred();
    render(<App work={work.promise} />);
    if (busy) {
      await act(async () => screen.getByTestId("save").click());
    }
    log.push("--- click B");
    await act(async () => screen.getByTestId("tab-b").click());
    await flushTasks(2);
    log.push(`after click: content=${screen.getByTestId("content").textContent}`);
    await act(async () => work.resolve());
    await flushTasks(2);
    log.push(`after save: content=${screen.getByTestId("content").textContent}`);
    expect.fail("S3F busy=" + busy + "\n" + log.join("\n"));
  });
}
