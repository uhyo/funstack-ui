// A Suspense boundary inside the Listbox that is still dehydrated keeps its server HTML through
// the first commit and through the user's interactions (design/collection.md 17.11, #320): the
// state that changes after hydration reaches the Options through the Root's store, never through
// a context above the boundary. Each row fails when the fallback shows or React reports a
// recoverable error. Also the render counts of 17.8 (a pick renders the changed Options only).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Profiler, Suspense, memo, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  Gate,
  deferred,
  flushTasks,
  fulfilledPromise,
  hydrationGate,
} from "../__tests__/helpers.js";
import { hydrateLate, isHydrated } from "../__tests__/late-hydration.js";
import { Listbox } from "./index.js";

const option = (value: string) => document.getElementById(optionIdOf(value))!;
let prefix = "";
const optionIdOf = (value: string) => `${prefix}${value}`;
function findPrefix(): void {
  const first = document.querySelector('[role="option"]')!;
  prefix = first.id.slice(0, first.id.lastIndexOf("-option-") + "-option-".length);
}
const byValue = (value: string) => screen.getByTestId(`option-${value}`);

function Late({ gate }: { gate: Promise<void> }): ReactNode {
  return (
    <Suspense fallback={<Listbox.Status>Loading</Listbox.Status>}>
      <Gate promise={gate}>
        <Listbox.Option value="c" data-testid="option-c">
          Cherry
        </Listbox.Option>
        <Listbox.Option value="d" data-testid="option-d">
          Date
        </Listbox.Option>
      </Gate>
    </Suspense>
  );
}

/** The boundary is created by a consumer component inside the List (the common shape). */
function Fruits({
  gate,
  label = true,
  empty = true,
  multiple = false,
  defaultValue,
  action,
  disabled,
}: {
  gate: Promise<void>;
  label?: boolean;
  empty?: boolean;
  multiple?: boolean;
  defaultValue?: string | string[];
  action?: (next: unknown, details: { reject(): void }) => Promise<void>;
  disabled?: boolean;
}): ReactNode {
  const list = (
    <Listbox.List {...(!label && { "aria-label": "Fruits" })} data-testid="list">
      <Listbox.Option value="a" data-testid="option-a">
        Apple
      </Listbox.Option>
      <Listbox.Option value="b" data-testid="option-b">
        Banana
      </Listbox.Option>
      <Late gate={gate} />
    </Listbox.List>
  );
  const parts = (
    <>
      {label && <Listbox.Label>Fruits</Listbox.Label>}
      {list}
      {empty && <Listbox.Empty>Nothing</Listbox.Empty>}
    </>
  );
  return multiple ? (
    <Listbox.Root
      selectionMode="multiple"
      defaultValue={defaultValue as string[] | undefined}
      valueChangeAction={action}
      disabled={disabled}
    >
      {parts}
    </Listbox.Root>
  ) : (
    <Listbox.Root
      defaultValue={defaultValue as string | undefined}
      valueChangeAction={action}
      disabled={disabled}
    >
      {parts}
    </Listbox.Root>
  );
}

async function hydrateFruits(props: Omit<Parameters<typeof Fruits>[0], "gate">) {
  const g = hydrationGate();
  const result = await hydrateLate(
    <Fruits gate={fulfilledPromise()} {...props} />,
    <Fruits gate={g.promise} {...props} />,
  );
  findPrefix();
  return { ...result, gate: g };
}

describe("Listbox: a dehydrated boundary in the List keeps its server HTML (collection.md 17.11)", () => {
  it.each([
    { label: true, empty: true },
    { label: false, empty: true },
    { label: true, empty: false },
    { label: false, empty: false },
  ])("hydration alone (Label $label, Empty $empty)", async (parts) => {
    const { sawFallback, errors, gate } = await hydrateFruits(parts);
    expect(byValue("c")).toBeInTheDocument();
    expect(isHydrated(byValue("c"))).toBe(false);
    expect(sawFallback()).toBe(false);
    await act(async () => gate.open());
    await flushTasks(2);
    expect(sawFallback()).toBe(false);
    expect(errors).toEqual([]);
    expect(isHydrated(byValue("c"))).toBe(true);
    expect(screen.getByTestId("list")).not.toHaveAttribute("aria-busy");
  });

  it("a pick during the window; the late Options show the current selection once hydrated", async () => {
    const d = deferred();
    const { sawFallback, errors, gate } = await hydrateFruits({
      defaultValue: "c",
      action: () => d.promise,
    });
    expect(byValue("c")).toHaveAttribute("aria-selected", "true");
    fireEvent.click(byValue("a"));
    await flushTasks(1);
    expect(byValue("a")).toHaveAttribute("aria-selected", "true");
    expect(byValue("a")).toHaveAttribute("data-pending");
    expect(sawFallback()).toBe(false);
    await act(async () => d.resolve());
    await flushTasks(1);
    expect(byValue("a")).not.toHaveAttribute("data-pending");
    expect(sawFallback()).toBe(false);
    await act(async () => gate.open());
    await flushTasks(2);
    expect(sawFallback()).toBe(false);
    expect(errors).toEqual([]);
    // The late Option hydrated with the server snapshot, then took the current selection.
    expect(option("c")).toHaveAttribute("aria-selected", "false");
    expect(byValue("a")).toHaveAttribute("aria-selected", "true");
  });

  it("the late content arrives during a pick: it hydrates once the action is over, with the current selection", async () => {
    const d = deferred();
    const { sawFallback, errors, gate } = await hydrateFruits({
      defaultValue: "c",
      action: () => d.promise,
    });
    fireEvent.click(byValue("b"));
    await flushTasks(1);
    await act(async () => gate.open());
    await flushTasks(2);
    // React holds the boundary's hydration while the async action is in flight (measured with
    // React alone); its server HTML stays.
    expect(option("c")).toHaveAttribute("aria-selected", "true");
    await act(async () => d.resolve());
    await flushTasks(2);
    expect(option("c")).toHaveAttribute("aria-selected", "false");
    expect(option("c")).not.toHaveAttribute("data-pending");
    expect(byValue("b")).toHaveAttribute("aria-selected", "true");
    expect(sawFallback()).toBe(false);
    expect(errors).toEqual([]);
  });

  it("a rejected pick rolls back without the fallback", async () => {
    const d = deferred();
    const { sawFallback, errors, gate } = await hydrateFruits({
      defaultValue: "c",
      action: async (_next, details) => {
        await d.promise;
        details.reject();
      },
    });
    fireEvent.click(byValue("a"));
    await flushTasks(1);
    expect(byValue("a")).toHaveAttribute("aria-selected", "true");
    await act(async () => d.resolve());
    await flushTasks(1);
    expect(byValue("a")).toHaveAttribute("aria-selected", "false");
    await act(async () => gate.open());
    await flushTasks(2);
    expect(option("c")).toHaveAttribute("aria-selected", "true");
    expect(sawFallback()).toBe(false);
    expect(errors).toEqual([]);
  });

  it("multiple: a toggle and a Shift range during the window", async () => {
    const { sawFallback, errors, gate } = await hydrateFruits({
      multiple: true,
      defaultValue: ["d"],
      action: () => Promise.resolve(),
    });
    fireEvent.click(byValue("a"));
    await flushTasks(1);
    fireEvent.click(byValue("b"), { shiftKey: true });
    await flushTasks(2);
    expect(byValue("a")).toHaveAttribute("aria-selected", "true");
    expect(byValue("b")).toHaveAttribute("aria-selected", "true");
    expect(sawFallback()).toBe(false);
    await act(async () => gate.open());
    await flushTasks(2);
    expect(option("d")).toHaveAttribute("aria-selected", "true");
    expect(sawFallback()).toBe(false);
    expect(errors).toEqual([]);
  });

  it("a disabled change that does not render the List's children again", async () => {
    // The consumer's state is above the Root; the List element is memoized, so only the Root
    // renders again (a change of the consumer's own context would be the documented limit).
    let setDisabled!: (next: boolean) => void;
    const MemoList = memo(function MemoList({ gate }: { gate: Promise<void> }) {
      return (
        <Listbox.List aria-label="Fruits" data-testid="list">
          <Listbox.Option value="a" data-testid="option-a">
            Apple
          </Listbox.Option>
          <Late gate={gate} />
        </Listbox.List>
      );
    });
    function App({ gate }: { gate: Promise<void> }): ReactNode {
      const [disabled, set] = useState(false);
      setDisabled = set;
      return (
        <Listbox.Root disabled={disabled}>
          <MemoList gate={gate} />
        </Listbox.Root>
      );
    }
    const g = hydrationGate();
    const { sawFallback, errors } = await hydrateLate(
      <App gate={fulfilledPromise()} />,
      <App gate={g.promise} />,
    );
    findPrefix();
    act(() => setDisabled(true));
    await flushTasks(1);
    expect(screen.getByTestId("list")).toHaveAttribute("aria-disabled", "true");
    expect(byValue("a")).toHaveAttribute("aria-disabled", "true");
    expect(sawFallback()).toBe(false);
    await act(async () => g.open());
    await flushTasks(2);
    expect(option("c")).toHaveAttribute("aria-disabled", "true");
    expect(sawFallback()).toBe(false);
    expect(errors).toEqual([]);
  });

  it("function children of the List creating the boundary: kept while the List's state is unchanged", async () => {
    function App({ gate }: { gate: Promise<void> }): ReactNode {
      return (
        <Listbox.Root>
          <Listbox.List aria-label="Fruits" data-testid="list">
            {() => (
              <>
                <Listbox.Option value="a" data-testid="option-a">
                  Apple
                </Listbox.Option>
                <Suspense fallback={<Listbox.Status>Loading</Listbox.Status>}>
                  <Gate promise={gate}>
                    <Listbox.Option value="c" data-testid="option-c">
                      Cherry
                    </Listbox.Option>
                  </Gate>
                </Suspense>
              </>
            )}
          </Listbox.List>
        </Listbox.Root>
      );
    }
    const g = hydrationGate();
    // No Label and no Empty: their presence changes at the first commit, and the settling
    // changes `aria-busy`, none of which is in the List's state.
    const { sawFallback, errors } = await hydrateLate(
      <App gate={fulfilledPromise()} />,
      <App gate={g.promise} />,
    );
    expect(sawFallback()).toBe(false);
    await act(async () => g.open());
    await flushTasks(2);
    expect(sawFallback()).toBe(false);
    expect(errors).toEqual([]);
  });

  it("the documented limit: a boundary in the Root's function children shows the fallback on a pick", async () => {
    // Asserted so that a change in React is noticed (collection.md 17.11, "Not fixable").
    function App({ gate }: { gate: Promise<void> }): ReactNode {
      return (
        <Listbox.Root>
          {() => (
            <Listbox.List aria-label="Fruits">
              <Listbox.Option value="a" data-testid="option-a">
                Apple
              </Listbox.Option>
              <Suspense fallback={<Listbox.Status>Loading</Listbox.Status>}>
                <Gate promise={gate}>
                  <Listbox.Option value="c">Cherry</Listbox.Option>
                </Gate>
              </Suspense>
            </Listbox.List>
          )}
        </Listbox.Root>
      );
    }
    const g = hydrationGate();
    const { sawFallback } = await hydrateLate(
      <App gate={fulfilledPromise()} />,
      <App gate={g.promise} />,
    );
    fireEvent.click(byValue("a"));
    await flushTasks(1);
    expect(sawFallback()).toBe(true);
    await act(async () => g.open());
    await flushTasks(2);
  });
});

describe("Listbox: a pick renders the changed Options only (collection.md 17.8, 17.11)", () => {
  it("single: the old and the new Option render, no other; an arrow key renders none", async () => {
    const renders = new Map<string, number>();
    const Counted = ({ value }: { value: string }) => (
      <Profiler id={value} onRender={() => renders.set(value, (renders.get(value) ?? 0) + 1)}>
        <Listbox.Option value={value} data-testid={`option-${value}`}>
          {value}
        </Listbox.Option>
      </Profiler>
    );
    const values = Array.from({ length: 20 }, (_, i) => `v${i}`);
    const list = (
      <Listbox.List aria-label="Many">
        {values.map((value) => (
          <Counted key={value} value={value} />
        ))}
      </Listbox.List>
    );
    render(
      <Listbox.Root defaultValue="v3" valueChangeAction={() => Promise.resolve()}>
        {list}
      </Listbox.Root>,
    );
    await flushTasks(1);
    renders.clear();
    fireEvent.click(byValue("v7"));
    await flushTasks(2);
    expect(byValue("v7")).toHaveAttribute("aria-selected", "true");
    expect([...renders.keys()].sort()).toEqual(["v3", "v7"]);
    renders.clear();
    act(() => byValue("v7").focus());
    fireEvent.keyDown(byValue("v7"), { key: "ArrowDown" });
    await flushTasks(1);
    expect(document.activeElement).toBe(byValue("v8"));
    expect([...renders.keys()]).toEqual([]);
  });
});
