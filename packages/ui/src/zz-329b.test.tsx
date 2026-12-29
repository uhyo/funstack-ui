// proto/329b: the natural controlled code, the older save finishing last.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { deferred } from "./__tests__/helpers.js";
import { Toggle } from "./toggle/toggle.js";
import { Tabs } from "./tabs/index.js";
import { CheckboxGroup } from "./checkbox-group/index.js";

const flush = () => act(async () => {});

describe("329b item 1", () => {
  it("Toggle: controlled, the first save finishes last", async () => {
    const saves: { next: boolean; d: ReturnType<typeof deferred<void>> }[] = [];
    function App() {
      const [on, setOn] = useState(false);
      return (
        <Toggle
          pressed={on}
          pressedChangeAction={async (next) => {
            const d = deferred<void>();
            saves.push({ next, d });
            await d.promise;
            setOn(next);
          }}
        >
          T
        </Toggle>
      );
    }
    render(<App />);
    const b = screen.getByRole("button");
    await act(async () => fireEvent.click(b));
    await act(async () => fireEvent.click(b));
    expect(b).toHaveAttribute("aria-pressed", "false");
    // Today both saves are in flight; queued, only the first.
    const started = saves.length;
    if (saves[1]) await act(async () => saves[1]!.d.resolve());
    await act(async () => saves[0]!.d.resolve());
    await flush();
    if (started === 1 && saves[1]) await act(async () => saves[1]!.d.resolve());
    await flush();
    expect({ started, order: saves.map((s) => s.next), pressed: b.getAttribute("aria-pressed") }).toEqual({
      started: 1,
      order: [true, false],
      pressed: "false",
    });
  });

  it("Tabs: three quick selections, the middle one is never saved", async () => {
    const saves: { next: string; d: ReturnType<typeof deferred<void>> }[] = [];
    function App() {
      const [tab, setTab] = useState("a");
      return (
        <Tabs.Root
          value={tab}
          valueChangeAction={async (next) => {
            const d = deferred<void>();
            saves.push({ next, d });
            await d.promise;
            setTab(next);
          }}
        >
          <Tabs.List aria-label="t">
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
            <Tabs.Tab value="c">C</Tabs.Tab>
            <Tabs.Tab value="d">D</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a">pa</Tabs.Panel>
          <Tabs.Panel value="b">pb</Tabs.Panel>
          <Tabs.Panel value="c">pc</Tabs.Panel>
          <Tabs.Panel value="d">pd</Tabs.Panel>
        </Tabs.Root>
      );
    }
    render(<App />);
    for (const name of ["B", "C", "D"]) {
      await act(async () => fireEvent.click(screen.getByRole("tab", { name })));
    }
    expect(screen.getByRole("tab", { name: "D" })).toHaveAttribute("aria-selected", "true");
    expect(saves.map((s) => s.next)).toEqual(["b"]);
    await act(async () => saves[0]!.d.resolve());
    await flush();
    expect(saves.map((s) => s.next)).toEqual(["b", "d"]);
    await act(async () => saves[1]!.d.resolve());
    await flush();
    expect(screen.getByRole("tab", { name: "D" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "D" })).not.toHaveAttribute("data-pending");
  });

  it("CheckboxGroup: controlled, two ticks, the first save finishes last", async () => {
    const saves: { next: readonly string[]; d: ReturnType<typeof deferred<void>> }[] = [];
    function App() {
      const [v, setV] = useState<readonly string[]>([]);
      return (
        <CheckboxGroup.Root
          aria-label="g"
          value={v as string[]}
          valueChangeAction={async (next) => {
            const d = deferred<void>();
            saves.push({ next, d });
            await d.promise;
            setV(next);
          }}
        >
          <CheckboxGroup.Item value="a" aria-label="a" />
          <CheckboxGroup.Item value="b" aria-label="b" />
        </CheckboxGroup.Root>
      );
    }
    render(<App />);
    await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: "a" })));
    await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: "b" })));
    const started = saves.length;
    if (saves[1]) await act(async () => saves[1]!.d.resolve());
    await act(async () => saves[0]!.d.resolve());
    await flush();
    if (started === 1 && saves[1]) await act(async () => saves[1]!.d.resolve());
    await flush();
    expect({
      started,
      a: (screen.getByRole("checkbox", { name: "a" }) as HTMLInputElement).checked,
      b: (screen.getByRole("checkbox", { name: "b" }) as HTMLInputElement).checked,
      calls: saves.map((s) => s.next),
    }).toEqual({ started: 1, a: true, b: true, calls: [["a"], ["a", "b"]] });
  });

  it("CheckboxGroup: the first save fails, the second call carries both and the end agrees with the server", async () => {
    const saves: { next: readonly string[]; d: ReturnType<typeof deferred<void>> }[] = [];
    function App() {
      const [v, setV] = useState<readonly string[]>([]);
      return (
        <CheckboxGroup.Root
          aria-label="g"
          value={v as string[]}
          valueChangeAction={async (next, details) => {
            const d = deferred<void>();
            saves.push({ next, d });
            try {
              await d.promise;
            } catch {
              details.reject();
              return;
            }
            setV(next);
          }}
        >
          <CheckboxGroup.Item value="a" aria-label="a" />
          <CheckboxGroup.Item value="b" aria-label="b" />
        </CheckboxGroup.Root>
      );
    }
    render(<App />);
    await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: "a" })));
    await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: "b" })));
    await act(async () => saves[0]!.d.reject(new Error("no")));
    await flush();
    await act(async () => saves[1]?.d.resolve());
    await flush();
    expect({
      a: (screen.getByRole("checkbox", { name: "a" }) as HTMLInputElement).checked,
      b: (screen.getByRole("checkbox", { name: "b" }) as HTMLInputElement).checked,
      calls: saves.map((s) => s.next),
    }).toEqual({ a: true, b: true, calls: [["a"], ["a", "b"]] });
  });
});
