// A Suspense boundary inside the TagGroup that is still dehydrated keeps its server HTML through
// the first commit and through removals (design/collection.md 17.11, tag-group.md 7, #320): the
// removing set reaches the Tags through the Root's store. Each row fails when the fallback shows
// or React reports a recoverable error. Also the render counts of 17.8.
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
import type { Rejectable } from "../internal/types.js";
import { TagGroup } from "./index.js";
import type { TagGroupRemoveDetails } from "./index.js";

const tag = (value: string) => screen.queryByTestId(`tag-${value}`);
const rm = (value: string) => screen.getByTestId(`rm-${value}`);

function Tag({ value }: { value: string }): ReactNode {
  return (
    <TagGroup.Tag value={value} data-testid={`tag-${value}`}>
      {value}
      <TagGroup.Remove aria-label={`Remove ${value}`} data-testid={`rm-${value}`}>
        ×
      </TagGroup.Remove>
    </TagGroup.Tag>
  );
}

/** Tags loaded later: a consumer component creating the boundary inside the List. */
function LateTags({ gate }: { gate: Promise<void> }): ReactNode {
  return (
    <Suspense fallback={<li>Loading</li>}>
      <Gate promise={gate}>
        <Tag value="late1" />
        <Tag value="late2" />
      </Gate>
    </Suspense>
  );
}

type Remove = (value: string, details: TagGroupRemoveDetails & Rejectable) => Promise<void>;

function Labels({
  gate,
  label = true,
  empty = true,
  removeAction,
}: {
  gate: Promise<void>;
  label?: boolean;
  empty?: boolean;
  removeAction?: Remove;
}): ReactNode {
  return (
    <TagGroup.Root removeAction={removeAction}>
      {label && <TagGroup.Label>Labels</TagGroup.Label>}
      <TagGroup.List data-testid="list" {...(!label && { "aria-label": "Labels" })}>
        <Tag value="bug" />
        <Tag value="docs" />
        <Tag value="ui" />
        <LateTags gate={gate} />
      </TagGroup.List>
      {empty && <TagGroup.Empty>No labels</TagGroup.Empty>}
    </TagGroup.Root>
  );
}

async function hydrateLabels(props: Omit<Parameters<typeof Labels>[0], "gate">) {
  const g = hydrationGate();
  const result = await hydrateLate(
    <Labels gate={fulfilledPromise()} {...props} />,
    <Labels gate={g.promise} {...props} />,
  );
  return { ...result, gate: g };
}

async function finish({
  sawFallback,
  errors,
  gate,
}: Awaited<ReturnType<typeof hydrateLabels>>): Promise<void> {
  expect(sawFallback()).toBe(false);
  await act(async () => gate.open());
  await flushTasks(2);
  expect(sawFallback()).toBe(false);
  expect(errors).toEqual([]);
  expect(isHydrated(tag("late1")!)).toBe(true);
}

describe("TagGroup: a dehydrated boundary in the List keeps its server HTML (collection.md 17.11)", () => {
  it.each([
    { label: true, empty: true },
    { label: false, empty: true },
    { label: true, empty: false },
    { label: false, empty: false },
  ])("hydration alone (Label $label, Empty $empty)", async (parts) => {
    const h = await hydrateLabels({ ...parts, removeAction: () => Promise.resolve() });
    expect(tag("late1")).toBeInTheDocument();
    await finish(h);
  });

  it("a boundary inside a Tag: kept through hydration and a removal of another Tag", async () => {
    const d = deferred();
    function App({ gate }: { gate: Promise<void> }): ReactNode {
      return (
        <TagGroup.Root removeAction={() => d.promise}>
          <TagGroup.List aria-label="Labels">
            <Tag value="bug" />
            <TagGroup.Tag value="slow" data-testid="tag-slow">
              <Suspense fallback="Loading">
                <Gate promise={gate}>
                  <span>slow</span>
                </Gate>
              </Suspense>
            </TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>
      );
    }
    const g = hydrationGate();
    const h = await hydrateLate(<App gate={fulfilledPromise()} />, <App gate={g.promise} />);
    await withRealScheduler(async () => {
      nativeClick(rm("bug"));
      await eventually(() => expect(tag("bug")).toBeNull());
      expect(h.sawFallback()).toBe(false);
      d.resolve();
      g.open();
      await eventually(() => expect(isHydrated(screen.getByText("slow"))).toBe(true));
    });
    expect(h.sawFallback()).toBe(false);
    expect(h.errors).toEqual([]);
  });

  it("a removal during the window", async () => {
    const d = deferred();
    const h = await hydrateLabels({ removeAction: () => d.promise });
    fireEvent.click(rm("docs"));
    await flushTasks(1);
    expect(tag("docs")).toBeNull();
    expect(screen.getByTestId("list")).toHaveAttribute("data-pending");
    expect(h.sawFallback()).toBe(false);
    await act(async () => d.resolve());
    await flushTasks(1);
    await finish(h);
  });

  it("a rejected removal: the Tag comes back once the late boundary has hydrated, without the fallback", async () => {
    const d = deferred();
    const h = await hydrateLabels({
      removeAction: async (_value, details) => {
        await d.promise;
        details.reject();
      },
    });
    await withRealScheduler(async () => {
      nativeClick(rm("docs"));
      await eventually(() => expect(tag("docs")).toBeNull());
      d.resolve();
      await realTime();
      // The return is rendered in the transition that ends the removal (tag-group.md 8), which
      // waits for the boundary to hydrate, as any transition reaching it does.
      expect(tag("docs")).toBeNull();
      expect(h.sawFallback()).toBe(false);
      h.gate.open();
      await eventually(() => {
        expect(tag("docs")).toBeInTheDocument();
        expect(isHydrated(tag("late1")!)).toBe(true);
      });
    });
    expect(h.sawFallback()).toBe(false);
    expect(h.errors).toEqual([]);
  });

  it("two overlapping removals", async () => {
    const first = deferred();
    const second = deferred();
    const h = await hydrateLabels({
      removeAction: (value) => (value === "bug" ? first.promise : second.promise),
    });
    fireEvent.click(rm("bug"));
    await flushTasks(1);
    fireEvent.click(rm("ui"));
    await flushTasks(1);
    expect(tag("bug")).toBeNull();
    expect(tag("ui")).toBeNull();
    expect(h.sawFallback()).toBe(false);
    await act(async () => first.resolve());
    await flushTasks(1);
    await act(async () => second.resolve());
    await flushTasks(1);
    await finish(h);
  });
});

describe("TagGroup: a removal renders the removed Tag only (collection.md 17.8, 17.11)", () => {
  it("one Tag renders on a removal; at its end only that Tag's view renders again", async () => {
    // Profiler: renders scheduled through the store. The Tags' `className` function counts the
    // memoized views: the end of a removal changes the context of ended removals, which every
    // Tag's outer part reads in that transition (tag-group.md 7).
    const renders = new Map<string, number>();
    const views = new Map<string, number>();
    const values = Array.from({ length: 12 }, (_, i) => `t${i}`);
    const d = deferred();
    render(
      <TagGroup.Root removeAction={() => d.promise}>
        <TagGroup.List aria-label="Many">
          {values.map((value) => (
            <Profiler
              key={value}
              id={value}
              onRender={() => renders.set(value, (renders.get(value) ?? 0) + 1)}
            >
              <TagGroup.Tag
                value={value}
                data-testid={`tag-${value}`}
                className={() => {
                  views.set(value, (views.get(value) ?? 0) + 1);
                  return undefined;
                }}
              >
                {value}
                <TagGroup.Remove aria-label={`Remove ${value}`} data-testid={`rm-${value}`} />
              </TagGroup.Tag>
            </Profiler>
          ))}
        </TagGroup.List>
      </TagGroup.Root>,
    );
    await flushTasks(1);
    renders.clear();
    views.clear();
    fireEvent.click(rm("t4"));
    await flushTasks(2);
    expect(tag("t4")).toBeNull();
    expect([...renders.keys()]).toEqual(["t4"]);
    expect([...views.keys()]).toEqual([]);
    // The app keeps t4 (no data change): it comes back when the action ends.
    await act(async () => d.resolve());
    await flushTasks(1);
    expect(tag("t4")).toBeInTheDocument();
    expect([...views.keys()]).toEqual(["t4"]);
  });
});
