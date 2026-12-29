// A Suspense boundary inside an open Group that is still dehydrated keeps its server HTML through
// the first commit and through the user's interactions (design/collection.md 17.11, tree.md 8,
// #320): the open set, the selection and the pending state reach the Rows through the Root's
// store; the one context that changes, the shown open set, changes in the action's transition.
// Each row fails when the fallback shows or React reports a recoverable error. Also the render
// counts of 17.8.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Profiler, Suspense } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  Gate,
  deferred,
  flushTasks,
  fulfilledPromise,
  hydrationGate,
} from "../__tests__/helpers.js";
import {
  eventually,
  hydrateLate,
  isHydrated,
  nativeClick,
  realTime,
  withRealScheduler,
} from "../__tests__/late-hydration.js";
import { Tree } from "./index.js";
import type { TreeRootProps } from "./index.js";

const row = (value: string) => screen.getByTestId(`row-${value}`);
const ind = (value: string) => screen.getByTestId(`ind-${value}`);
const list = () => screen.getByTestId("list");

function Leaf({ value }: { value: string }): ReactNode {
  return (
    <Tree.Item value={value}>
      <Tree.Row data-testid={`row-${value}`}>{value}</Tree.Row>
    </Tree.Item>
  );
}

/** The src listing: a consumer component creating the boundary inside the Group. */
function SrcListing({ gate }: { gate: Promise<void> }): ReactNode {
  return (
    <Suspense fallback={<Tree.Status>Loading</Tree.Status>}>
      <Gate promise={gate}>
        <Leaf value="src/a" />
        <Leaf value="src/b" />
      </Gate>
    </Suspense>
  );
}

type FilesProps = { gate: Promise<void>; label?: boolean; empty?: boolean } & Omit<
  TreeRootProps,
  "children"
>;

function Files({ gate, label = true, empty = true, ...root }: FilesProps): ReactNode {
  return (
    <Tree.Root defaultOpen={["src"]} {...(root as TreeRootProps)}>
      {label && <Tree.Label>Files</Tree.Label>}
      <Tree.List data-testid="list" {...(!label && { "aria-label": "Files" })}>
        <Tree.Item value="src" branch>
          <Tree.Row data-testid="row-src">
            <Tree.Indicator data-testid="ind-src">▸</Tree.Indicator>
            src
          </Tree.Row>
          <Tree.Group>
            <SrcListing gate={gate} />
          </Tree.Group>
        </Tree.Item>
        <Tree.Item value="docs" branch>
          <Tree.Row data-testid="row-docs">
            <Tree.Indicator data-testid="ind-docs">▸</Tree.Indicator>
            docs
          </Tree.Row>
          <Tree.Group data-testid="group-docs">
            <Leaf value="docs/intro" />
          </Tree.Group>
        </Tree.Item>
        <Leaf value="readme" />
      </Tree.List>
      {empty && <Tree.Empty>Nothing</Tree.Empty>}
    </Tree.Root>
  );
}

async function hydrateFiles(props: Omit<FilesProps, "gate">) {
  const g = hydrationGate();
  const result = await hydrateLate(
    <Files gate={fulfilledPromise()} {...props} />,
    <Files gate={g.promise} {...props} />,
  );
  return { ...result, gate: g };
}

async function finish({
  sawFallback,
  errors,
  gate,
}: Awaited<ReturnType<typeof hydrateFiles>>): Promise<void> {
  expect(sawFallback()).toBe(false);
  expect(isHydrated(row("src/a"))).toBe(false);
  await act(async () => gate.open());
  await flushTasks(2);
  expect(sawFallback()).toBe(false);
  expect(errors).toEqual([]);
  expect(isHydrated(row("src/a"))).toBe(true);
}

/**
 * The same with an open or a close in flight: its transition waits for the boundary, which `act`
 * never resumes (`withRealScheduler`), so the gate opens under the real scheduler.
 */
async function finishReal(
  { sawFallback, errors, gate }: Awaited<ReturnType<typeof hydrateFiles>>,
  converged: () => void = () => {},
): Promise<void> {
  expect(sawFallback()).toBe(false);
  expect(isHydrated(row("src/a"))).toBe(false);
  await withRealScheduler(async () => {
    gate.open();
    await eventually(() => {
      expect(isHydrated(row("src/a"))).toBe(true);
      converged();
    });
  });
  expect(sawFallback()).toBe(false);
  expect(errors).toEqual([]);
}

describe("Tree: a dehydrated boundary in a Group keeps its server HTML (collection.md 17.11)", () => {
  it.each([
    { label: true, empty: true },
    { label: false, empty: true },
    { label: true, empty: false },
    { label: false, empty: false },
  ])("hydration alone (Label $label, Empty $empty)", async (parts) => {
    const h = await hydrateFiles(parts);
    expect(row("src/a")).toBeInTheDocument();
    await finish(h);
    expect(list()).not.toHaveAttribute("aria-busy");
  });

  it("an Indicator opens another branch: its Group shows once the late boundary hydrated", async () => {
    const h = await hydrateFiles({});
    await withRealScheduler(async () => {
      nativeClick(ind("docs"));
      await eventually(() => {
        expect(row("docs")).toHaveAttribute("data-open");
        expect(row("docs")).toHaveAttribute("data-pending");
      });
      await realTime();
    });
    // The Row flips at once; the Group opens in the transition, which waits for the boundary
    // (the accepted cost, tree.md 8).
    expect(row("docs")).toHaveAttribute("data-pending");
    expect(row("docs")).toHaveAttribute("aria-expanded", "false");
    await finishReal(h, () => {
      expect(row("docs")).toHaveAttribute("aria-expanded", "true");
      expect(row("docs")).not.toHaveAttribute("data-pending");
      expect(screen.getByTestId("group-docs")).toBeInTheDocument();
    });
  });

  it("a Row click closes and opens another branch (selectionMode none)", async () => {
    const h = await hydrateFiles({ defaultOpen: ["src", "docs"] });
    await withRealScheduler(async () => {
      nativeClick(row("docs"));
      await eventually(() => expect(row("docs")).not.toHaveAttribute("data-open"));
      expect(h.sawFallback()).toBe(false);
      nativeClick(row("docs"));
      await eventually(() => expect(row("docs")).toHaveAttribute("data-open"));
    });
    await finishReal(h, () => expect(row("docs")).toHaveAttribute("aria-expanded", "true"));
  });

  it("a pick during the window; its commit and the late Rows' selection once the boundary hydrated", async () => {
    const d = deferred();
    const h = await hydrateFiles({
      selectionMode: "single",
      defaultValue: "src/a",
      valueChangeAction: () => d.promise,
    } as Omit<FilesProps, "gate">);
    await withRealScheduler(async () => {
      nativeClick(row("readme"));
      await eventually(() => {
        expect(row("readme")).toHaveAttribute("aria-selected", "true");
        expect(row("readme")).toHaveAttribute("data-pending");
      });
      expect(h.sawFallback()).toBe(false);
      d.resolve();
      await realTime();
      // The commit that ends the action waits for the boundary (collection.md 17.11 rule 5).
      expect(row("readme")).toHaveAttribute("data-pending");
    });
    await finishReal(h, () => {
      expect(row("readme")).not.toHaveAttribute("data-pending");
      expect(row("src/a")).toHaveAttribute("aria-selected", "false");
      expect(row("readme")).toHaveAttribute("aria-selected", "true");
    });
  });

  it("a rejected open rolls back at once, without the fallback", async () => {
    const answer = deferred();
    const h = await hydrateFiles({
      openChangeAction: async (_next, details) => {
        await answer.promise;
        details.reject();
      },
    });
    await withRealScheduler(async () => {
      nativeClick(ind("docs"));
      await eventually(() => expect(row("docs")).toHaveAttribute("data-open"));
      answer.resolve();
      // A failed change of a set does not wait for the end of its transition (conventions 2.5
      // rule 7), which the boundary holds.
      await eventually(() => expect(row("docs")).not.toHaveAttribute("data-open"));
      await realTime();
    });
    await finishReal(h, () => {
      expect(row("docs")).not.toHaveAttribute("data-open");
      expect(row("docs")).toHaveAttribute("aria-expanded", "false");
    });
  });

  it("* opens the sibling branches", async () => {
    const h = await hydrateFiles({});
    act(() => row("readme").focus());
    await withRealScheduler(async () => {
      row("readme").dispatchEvent(
        new KeyboardEvent("keydown", { key: "*", bubbles: true, cancelable: true }),
      );
      await eventually(() => expect(row("docs")).toHaveAttribute("data-open"));
    });
    await finishReal(h, () => expect(row("docs")).toHaveAttribute("aria-expanded", "true"));
  });

  it("closing the branch whose Group holds the boundary", async () => {
    const h = await hydrateFiles({});
    await withRealScheduler(async () => {
      nativeClick(ind("src"));
      await eventually(() => expect(row("src")).not.toHaveAttribute("data-open"));
      expect(h.sawFallback()).toBe(false);
      h.gate.open();
      // Closed once the boundary hydrated: its content left with the Group.
      await eventually(() => {
        expect(row("src")).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByTestId("row-src/a")).toBeNull();
      });
    });
    expect(h.sawFallback()).toBe(false);
    expect(h.errors).toEqual([]);
  });

  it("function children of a Group creating the boundary: kept on a pick elsewhere", async () => {
    function App({ gate }: { gate: Promise<void> }): ReactNode {
      return (
        <Tree.Root selectionMode="single" defaultOpen={["src"]}>
          <Tree.List aria-label="Files" data-testid="list">
            <Tree.Item value="src" branch>
              <Tree.Row data-testid="row-src">src</Tree.Row>
              <Tree.Group>
                {() => (
                  <Suspense fallback={<Tree.Status>Loading</Tree.Status>}>
                    <Gate promise={gate}>
                      <Leaf value="src/a" />
                    </Gate>
                  </Suspense>
                )}
              </Tree.Group>
            </Tree.Item>
            <Leaf value="readme" />
          </Tree.List>
        </Tree.Root>
      );
    }
    const g = hydrationGate();
    const h = await hydrateLate(<App gate={fulfilledPromise()} />, <App gate={g.promise} />);
    await withRealScheduler(async () => {
      nativeClick(row("readme"));
      await eventually(() => expect(row("readme")).toHaveAttribute("aria-selected", "true"));
    });
    await finishReal({ ...h, gate: g });
  });
});

describe("Tree: a change renders the changed Rows only (collection.md 17.8, 17.11)", () => {
  it("a pick renders the old and the new Row; an open renders one Row view; an arrow key none", async () => {
    // Profiler: renders scheduled through the store (a subscriber's own update). The Rows'
    // `className` function counts the memoized views: an open changes the shown set, a context
    // every Row's outer part reads in the open's transition (tree.md 8, 11).
    const renders = new Map<string, number>();
    const views = new Map<string, number>();
    const values = Array.from({ length: 20 }, (_, i) => `v${i}`);
    render(
      <Tree.Root selectionMode="single" defaultValue="v3">
        <Tree.List aria-label="Many">
          {values.map((value) => (
            <Profiler
              key={value}
              id={value}
              onRender={() => renders.set(value, (renders.get(value) ?? 0) + 1)}
            >
              <Tree.Item value={value} branch={value === "v10"}>
                <Tree.Row
                  data-testid={`row-${value}`}
                  className={() => {
                    views.set(value, (views.get(value) ?? 0) + 1);
                    return undefined;
                  }}
                >
                  <Tree.Indicator data-testid={`ind-${value}`}>▸</Tree.Indicator>
                  {value}
                </Tree.Row>
                <Tree.Group>
                  <Leaf value={`${value}/child`} />
                </Tree.Group>
              </Tree.Item>
            </Profiler>
          ))}
        </Tree.List>
      </Tree.Root>,
    );
    await flushTasks(1);
    renders.clear();
    views.clear();
    fireEvent.click(row("v7"));
    await flushTasks(2);
    expect(row("v7")).toHaveAttribute("aria-selected", "true");
    expect([...renders.keys()].sort()).toEqual(["v3", "v7"]);
    expect([...views.keys()].sort()).toEqual(["v3", "v7"]);
    views.clear();
    fireEvent.click(ind("v10"));
    await flushTasks(2);
    expect(row("v10")).toHaveAttribute("aria-expanded", "true");
    expect([...views.keys()]).toEqual(["v10"]);
    renders.clear();
    views.clear();
    act(() => row("v7").focus());
    fireEvent.keyDown(row("v7"), { key: "ArrowDown" });
    await flushTasks(1);
    expect(document.activeElement).toBe(row("v8"));
    expect([...renders.keys()]).toEqual([]);
    expect([...views.keys()]).toEqual([]);
  });
});
