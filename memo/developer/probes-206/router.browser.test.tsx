// PROBE #206 review N3: a Tabs controlled by a useSyncExternalStore "router" (the mechanism of
// TanStack Router), with a type map on its Panels. When does the Panel switch, which view
// transitions start, with which types, and is the switch held by a pending action?
import { render, screen } from "@testing-library/react";
import { startTransition, useSyncExternalStore, useTransition } from "react";
import type { ViewTransitionClass } from "react";
import { server } from "vitest/browser";
import { expect, it } from "vitest";
import { leaveActEnvironment, sleep, spyViewTransitions } from "../__tests__/browser-helpers.js";
import { deferred } from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { Tabs } from "../tabs/index.js";

function createStore(initial: string) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: string) => {
      value = next;
      for (const l of listeners) l();
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

function Busy({ work }: { work: Deferred<void> }) {
  const [busy, start] = useTransition();
  return (
    <button
      data-testid="busy"
      data-busy={busy ? "" : undefined}
      onClick={() => start(() => work.promise)}
    >
      busy
    </button>
  );
}

function App({
  store,
  map,
  work,
  wrapped,
}: {
  wrapped: boolean;
  store: ReturnType<typeof createStore>;
  map: ViewTransitionClass;
  work: Deferred<void>;
}) {
  const tab = useSyncExternalStore(store.subscribe, store.get);
  return (
    <>
      <Busy work={work} />
      <Tabs.Root value={tab} valueChangeAction={(next) => (wrapped ? startTransition(() => store.set(next)) : store.set(next))}>
        <Tabs.List>
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b" data-testid="tab-b">
            B
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" transition={map}>
          <span data-testid="panel-a">a</span>
        </Tabs.Panel>
        <Tabs.Panel value="b" transition={map}>
          <span data-testid="panel-b">b</span>
        </Tabs.Panel>
      </Tabs.Root>
    </>
  );
}

const maps: Record<string, ViewTransitionClass> = {
  "types only": { "fsui-tabs-next": "slide", "fsui-tabs-prev": "slide", default: "none" },
  "default class": { "fsui-tabs-next": "slide", "fsui-tabs-prev": "slide", default: "fade" },
};

it("router probe", async () => {
  leaveActEnvironment();
  const rows: string[] = [];
  for (const [mapName, map] of Object.entries(maps)) {
    for (const how of ["click", "click-wrapped", "back"] as const) {
      for (const busy of [false, true]) {
        const store = createStore("a");
        const work = deferred();
        const view = render(<App store={store} map={map} work={work} wrapped={how === "click-wrapped"} />);
        await sleep(50);
        if (busy) screen.getByTestId("busy").click();
        await sleep(20);
        const t0 = performance.now();
        const at = () => Math.round(performance.now() - t0);
        const log: string[] = [];
        const spy = spyViewTransitions((arg) => {
          const types = (arg as { types?: Iterable<string> })?.types;
          log.push(
            `${at()} VT ${JSON.stringify(types ? [...types].filter((t) => !t.startsWith("fsui-i-")) : null)} panelBAlready=${screen.queryByTestId("panel-b") !== null}`,
          );
        });
        if (how !== "back") screen.getByTestId("tab-b").click();
        else setTimeout(() => store.set("b"), 0); // popstate: a store write outside any event
        let switched = -1;
        while (at() < 400) {
          if (switched < 0 && screen.queryByTestId("panel-b")) switched = at();
          await new Promise((r) => requestAnimationFrame(r));
        }
        log.push(`switched ${switched}`);
        work.resolve();
        await sleep(200);
        rows.push(`${server.browser} map=${mapName} ${how} busy=${busy}: ${log.join(" | ")}`);
        spy.restore();
        view.unmount();
      }
    }
  }
  expect.fail("ROUTER\n" + rows.join("\n"));
}, 60_000);
