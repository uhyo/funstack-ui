// A Suspense boundary inside an open Group that is still dehydrated keeps its server HTML in a
// real browser, through the first commit, an open, a close and a pick (design/collection.md
// 17.11, tree.md 8, #320): the server HTML is streamed, every frame is watched for the fallback.
// Also the docs' TreeFileBrowser shape: picking README.md while the src/ listing is pending.
// Runs on Chromium, Firefox and WebKit.
import { screen } from "@testing-library/react";
import { Suspense, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { Gate, deferred, fulfilledPromise, hydrationGate } from "../__tests__/helpers.js";
import { isHydrated, nextFrame, streamLate } from "../__tests__/stream-late.js";
import { Tree } from "./index.js";
import type { TreeRootProps } from "./index.js";

const row = (value: string) => screen.getByTestId(`row-${value}`);
const ind = (value: string) => screen.getByTestId(`ind-${value}`);

function Leaf({ value }: { value: string }): ReactNode {
  return (
    <Tree.Item value={value}>
      <Tree.Row data-testid={`row-${value}`}>{value}</Tree.Row>
    </Tree.Item>
  );
}

function SrcListing({ gate }: { gate: Promise<void> }): ReactNode {
  return (
    <Suspense fallback={<Tree.Status>Loading</Tree.Status>}>
      <Gate promise={gate}>
        <Leaf value="src/a" />
      </Gate>
    </Suspense>
  );
}

function Files({
  gate,
  ...root
}: { gate: Promise<void> } & Omit<TreeRootProps, "children">): ReactNode {
  return (
    <Tree.Root defaultOpen={["src"]} {...(root as TreeRootProps)}>
      <Tree.Label>Files</Tree.Label>
      <Tree.List data-testid="list">
        <Tree.Item value="src" branch>
          <Tree.Row data-testid="row-src">
            <Tree.Indicator data-testid="ind-src">▸</Tree.Indicator>
            src
          </Tree.Row>
          <Tree.Group transition="fade">
            <SrcListing gate={gate} />
          </Tree.Group>
        </Tree.Item>
        <Tree.Item value="docs" branch>
          <Tree.Row data-testid="row-docs">
            <Tree.Indicator data-testid="ind-docs">▸</Tree.Indicator>
            docs
          </Tree.Row>
          <Tree.Group>
            <Leaf value="docs/intro" />
          </Tree.Group>
        </Tree.Item>
        <Leaf value="readme" />
      </Tree.List>
      <Tree.Empty>Nothing</Tree.Empty>
    </Tree.Root>
  );
}

async function streamFiles(props: Omit<TreeRootProps, "children"> = {}) {
  const g = hydrationGate();
  const h = await streamLate(
    <Files gate={fulfilledPromise()} {...props} />,
    <Files gate={g.promise} {...props} />,
  );
  expect(isHydrated(row("src"))).toBe(true);
  expect(isHydrated(row("src/a"))).toBe(false);
  return { ...h, gate: g };
}

async function finish(h: Awaited<ReturnType<typeof streamFiles>>): Promise<void> {
  expect(h.sawFallback()).toBe(false);
  h.gate.open();
  await expect.poll(() => isHydrated(row("src/a"))).toBe(true);
  await nextFrame();
  expect(h.sawFallback()).toBe(false);
  expect(h.errors).toEqual([]);
}

describe("Tree: a dehydrated boundary keeps its server HTML (browser, collection.md 17.11)", () => {
  it("hydration alone", async () => {
    const h = await streamFiles();
    await finish(h);
    await expect.poll(() => screen.getByTestId("list").hasAttribute("aria-busy")).toBe(false);
  });

  it("an open of another branch: the Row at once, the Group once the boundary hydrated", async () => {
    const h = await streamFiles();
    ind("docs").click();
    await nextFrame();
    expect(row("docs").hasAttribute("data-open")).toBe(true);
    expect(h.sawFallback()).toBe(false);
    await finish(h);
    await expect.poll(() => row("docs").getAttribute("aria-expanded")).toBe("true");
    expect(row("docs").hasAttribute("data-pending")).toBe(false);
  });

  it("a close of the branch holding the boundary", async () => {
    const h = await streamFiles();
    ind("src").click();
    await nextFrame();
    expect(row("src").hasAttribute("data-open")).toBe(false);
    expect(h.sawFallback()).toBe(false);
    h.gate.open();
    await expect.poll(() => row("src").getAttribute("aria-expanded")).toBe("false");
    expect(h.sawFallback()).toBe(false);
    expect(h.errors).toEqual([]);
  });

  it("a pick during the window; its commit and the late Row once the boundary hydrated", async () => {
    const d = deferred();
    const h = await streamFiles({
      selectionMode: "single",
      defaultValue: "src/a",
      valueChangeAction: () => d.promise,
    } as Omit<TreeRootProps, "children">);
    row("readme").click();
    await nextFrame();
    expect(row("readme").getAttribute("aria-selected")).toBe("true");
    expect(row("readme").hasAttribute("data-pending")).toBe(true);
    d.resolve();
    await nextFrame();
    await nextFrame();
    // The commit that ends the action waits for the boundary (collection.md 17.11 rule 5).
    expect(row("readme").hasAttribute("data-pending")).toBe(true);
    await finish(h);
    await expect.poll(() => row("readme").hasAttribute("data-pending")).toBe(false);
    await expect.poll(() => row("src/a").getAttribute("aria-selected")).toBe("false");
  });

  it("the docs' file browser: picking README.md while the src/ listing is pending", async () => {
    // TreeFileBrowser (packages/docs/src/examples): controlled `value` set by the action.
    function Browser({ gate }: { gate: Promise<void> }): ReactNode {
      const [selected, setSelected] = useState<string | null>("package.json");
      return (
        <>
          <Tree.Root
            selectionMode="single"
            value={selected}
            valueChangeAction={setSelected}
            defaultOpen={["src/"]}
          >
            <Tree.Label>Files</Tree.Label>
            <Tree.List>
              <Tree.Item value="src/" branch>
                <Tree.Row data-testid="row-src/">
                  <Tree.Indicator>›</Tree.Indicator>src
                </Tree.Row>
                <Tree.Group transition="demo-tree-group">
                  <Suspense fallback={<Tree.Status>Loading…</Tree.Status>}>
                    <Gate promise={gate}>
                      <Leaf value="src/index.ts" />
                    </Gate>
                  </Suspense>
                </Tree.Group>
              </Tree.Item>
              <Leaf value="package.json" />
              <Leaf value="README.md" />
            </Tree.List>
          </Tree.Root>
          <output data-testid="out">{selected}</output>
        </>
      );
    }
    const g = hydrationGate();
    const h = await streamLate(
      <Browser gate={fulfilledPromise()} />,
      <Browser gate={g.promise} />,
      {
        fallbackText: "Loading…",
      },
    );
    row("README.md").click();
    await nextFrame();
    expect(row("README.md").getAttribute("aria-selected")).toBe("true");
    expect(row("package.json").getAttribute("aria-selected")).toBe("false");
    expect(h.sawFallback()).toBe(false);
    g.open();
    await expect.poll(() => isHydrated(row("src/index.ts"))).toBe(true);
    await expect.poll(() => screen.getByTestId("out").textContent).toBe("README.md");
    expect(row("README.md").hasAttribute("data-pending")).toBe(false);
    expect(h.sawFallback()).toBe(false);
    expect(h.errors).toEqual([]);
  });
});
