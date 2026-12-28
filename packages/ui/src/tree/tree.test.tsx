// Tree (design/components/tree.md, design/collection.md): the value-action conformance of the open
// set and both selection modes (drivers in __tests__/drivers/tree.tsx), then the rows of the test
// plan in design/CHANGELOG.md "2026-12-13, #319: Tree (design)": server HTML and the 17.9
// settling, opening and closing (optimistic Rows, deferred Groups, lazy children), keepMounted,
// keys, selection, disabled, focus and its repair, links, memoized views, state, dev warnings.
// Transition types: tree-transition-types.test.tsx; types: tree.types.test.tsx. Browser-only rows
// (`:focus-visible`, scrolling, the accessibility tree, ViewTransition, axe, performance):
// tree.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Suspense, startTransition, use, useState } from "react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { onCleanup } from "../__tests__/cleanups.js";
import { treeMultipleDriver, treeOpenDriver, treeSingleDriver } from "../__tests__/drivers/tree.js";
import {
  Gate,
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  fulfilledPromise,
  hydrateFromServer,
  hydrationGate,
  setupUser,
  silenceErrors,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import { describeValueAction } from "../__tests__/value-action-suite.js";
import { TYPEAHEAD_RESET_MS } from "../internal/typeahead.js";
import type { Rejectable } from "../internal/types.js";
import { Tree } from "./index.js";
import type {
  TreeMultipleValueChangeDetails,
  TreeOpenChangeDetails,
  TreeRootProps,
  TreeValueChangeDetails,
} from "./index.js";

describeValueAction(treeOpenDriver);
describeValueAction(treeSingleDriver);
describeValueAction(treeMultipleDriver);

// --- Fixture ---------------------------------------------------------------------------------------

interface FileNode {
  readonly value: string;
  readonly name: string;
  readonly children?: readonly FileNode[];
}

// src/
//   index.ts
//   lib/
//     a.ts
//     b.ts
//   util.ts
// docs/
//   intro.md
// README.md
const FILES: readonly FileNode[] = [
  {
    value: "src",
    name: "src",
    children: [
      { value: "src/index.ts", name: "index.ts" },
      {
        value: "src/lib",
        name: "lib",
        children: [
          { value: "src/lib/a.ts", name: "a.ts" },
          { value: "src/lib/b.ts", name: "b.ts" },
        ],
      },
      { value: "src/util.ts", name: "util.ts" },
    ],
  },
  { value: "docs", name: "docs", children: [{ value: "docs/intro.md", name: "intro.md" }] },
  { value: "README.md", name: "README.md" },
];

interface NodesOptions {
  readonly disabledItems?: readonly string[];
  readonly keepMounted?: boolean;
  /** Values not rendered (a consumer-side removal). */
  readonly hide?: readonly string[];
  /** Counts the renders of each Row's content. */
  readonly onRowRender?: (value: string) => void;
}

function Nodes({
  nodes,
  options,
}: {
  nodes: readonly FileNode[];
  options: NodesOptions;
}): ReactNode {
  return nodes
    .filter((node) => !options.hide?.includes(node.value))
    .map((node) => (
      <Tree.Item
        key={node.value}
        value={node.value}
        branch={node.children !== undefined}
        disabled={options.disabledItems?.includes(node.value) ?? false}
        data-testid={`item-${node.value}`}
      >
        <Tree.Row data-testid={`row-${node.value}`}>
          {() => {
            options.onRowRender?.(node.value);
            return (
              <>
                <Tree.Indicator data-testid={`ind-${node.value}`}>{">"}</Tree.Indicator>
                {node.name}
              </>
            );
          }}
        </Tree.Row>
        {node.children !== undefined && (
          <Tree.Group
            data-testid={`group-${node.value}`}
            {...(options.keepMounted !== undefined && { keepMounted: options.keepMounted })}
          >
            <Nodes nodes={node.children} options={options} />
          </Tree.Group>
        )}
      </Tree.Item>
    ));
}

type FilesProps = TreeRootProps & NodesOptions & { readonly nodes?: readonly FileNode[] };

function Files({
  nodes = FILES,
  disabledItems,
  keepMounted,
  hide,
  onRowRender,
  ...root
}: FilesProps): ReactNode {
  const options: NodesOptions = {
    ...(disabledItems !== undefined && { disabledItems }),
    ...(keepMounted !== undefined && { keepMounted }),
    ...(hide !== undefined && { hide }),
    ...(onRowRender !== undefined && { onRowRender }),
  };
  return (
    <Tree.Root {...(root as TreeRootProps)}>
      <Tree.Label data-testid="label">Files</Tree.Label>
      <Tree.List data-testid="list">
        <Nodes nodes={nodes} options={options} />
      </Tree.List>
      <Tree.Empty data-testid="empty">Nothing</Tree.Empty>
    </Tree.Root>
  );
}

const row = (v: string) => screen.getByTestId(`row-${v}`);
const queryRow = (v: string) => screen.queryByTestId(`row-${v}`);
const ind = (v: string) => screen.getByTestId(`ind-${v}`);
const group = (v: string) => screen.queryByTestId(`group-${v}`);
const list = () => screen.getByTestId("list");
/** The value of the focused Row, `"list"` for the List, else the tag name. */
const focused = () => {
  const el = document.activeElement as HTMLElement | null;
  if (el === null) return null;
  if (el.dataset.testid === "list") return "list";
  return el.dataset.testid?.startsWith("row-") ? el.dataset.testid.slice(4) : el.tagName;
};
/** The Rows in the DOM, in document order. */
const rows = () =>
  [...document.querySelectorAll<HTMLElement>('[role="treeitem"]')].map(
    (el) => el.dataset.testid?.slice(4) ?? "",
  );
const selected = () =>
  [...document.querySelectorAll<HTMLElement>('[role="treeitem"][aria-selected="true"]')].map(
    (el) => el.dataset.testid?.slice(4) ?? "",
  );

/** Focus a Row as a press would (real focus, collection.md 17.4). */
function focusRow(v: string): void {
  act(() => row(v).focus());
}

/** Dispatches a `keydown` on the focused element; returns whether it was prevented. */
function keyDown(init: KeyboardEventInit): boolean {
  const target = document.activeElement!;
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  act(() => {
    target.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

/** The focus events of a block: the targets of `focusin`, as test ids. */
function recordFocusIns(): { readonly ins: string[]; stop(): void } {
  const ins: string[] = [];
  const on = (e: FocusEvent) => ins.push((e.target as HTMLElement).dataset.testid ?? "?");
  document.addEventListener("focusin", on);
  return { ins, stop: () => document.removeEventListener("focusin", on) };
}

type OpenAction = (next: string[], details: TreeOpenChangeDetails & Rejectable) => unknown;
type SingleAction = (next: string | null, details: TreeValueChangeDetails & Rejectable) => unknown;
type MultiAction = (
  next: string[],
  details: TreeMultipleValueChangeDetails & Rejectable,
) => unknown;

const messages = (spy: ReturnType<typeof silenceErrors>) => spy.mock.calls.map((c) => String(c[0]));

describe("Tree (jsdom)", () => {
  // --- Server HTML -------------------------------------------------------------------------------

  describe("server HTML and hydration (tree.md 8, collection.md 17.9)", () => {
    it("roles, levels, aria-expanded on branches only, open Groups present, closed absent, one Tab stop", () => {
      const host = document.createElement("div");
      host.innerHTML = renderToString(<Files defaultOpen={["src", "src/lib"]} />);
      const tree = host.querySelector('[role="tree"]')!;
      expect(tree.getAttribute("tabindex")).toBe("0");
      expect(tree.hasAttribute("aria-multiselectable")).toBe(false);
      const label = host.querySelector(`[id="${tree.getAttribute("aria-labelledby")}"]`);
      expect(label?.textContent).toBe("Files");
      const items = [...host.querySelectorAll<HTMLElement>('[role="treeitem"]')];
      const byValue = (v: string) => items.find((el) => el.dataset.testid === `row-${v}`)!;
      expect(items.map((el) => el.dataset.testid)).toEqual([
        "row-src",
        "row-src/index.ts",
        "row-src/lib",
        "row-src/lib/a.ts",
        "row-src/lib/b.ts",
        "row-src/util.ts",
        "row-docs",
        "row-README.md",
      ]);
      expect(byValue("src").getAttribute("aria-level")).toBe("1");
      expect(byValue("src/lib").getAttribute("aria-level")).toBe("2");
      expect(byValue("src/lib/a.ts").getAttribute("aria-level")).toBe("3");
      expect(byValue("README.md").getAttribute("aria-level")).toBe("1");
      expect(byValue("src").getAttribute("aria-expanded")).toBe("true");
      expect(byValue("docs").getAttribute("aria-expanded")).toBe("false");
      expect(byValue("src/index.ts").hasAttribute("aria-expanded")).toBe(false);
      expect(byValue("src").hasAttribute("data-open")).toBe(true);
      for (const el of items) {
        expect(el.getAttribute("tabindex")).toBe("-1");
        expect(el.hasAttribute("aria-selected")).toBe(false);
        expect(el.hasAttribute("aria-setsize")).toBe(false);
        expect(el.id).toContain("-item-");
      }
      expect(host.querySelector('[data-testid="group-src"]')?.getAttribute("role")).toBe("group");
      expect(host.querySelector('[data-testid="group-docs"]')).toBeNull();
      expect(host.querySelector('[data-testid="item-src"]')?.getAttribute("role")).toBe("none");
      // The Group is the Row's sibling, not its child: the Row's name is its own text.
      expect(byValue("src").textContent).toBe(">src");
      expect(host.querySelector('[data-testid="ind-src"]')?.getAttribute("aria-hidden")).toBe(
        "true",
      );
    });

    it("single mode: aria-selected on every Row; multiple: aria-multiselectable", () => {
      const host = document.createElement("div");
      host.innerHTML = renderToString(<Files selectionMode="single" defaultValue="docs" />);
      expect(
        [...host.querySelectorAll('[role="treeitem"]')].map((el) =>
          el.getAttribute("aria-selected"),
        ),
      ).toEqual(["false", "true", "false"]);
      host.innerHTML = renderToString(
        <Files selectionMode="multiple" defaultValue={["docs", "README.md"]} />,
      );
      expect(host.querySelector('[role="tree"]')!.getAttribute("aria-multiselectable")).toBe(
        "true",
      );
      expect(
        [...host.querySelectorAll('[role="treeitem"]')].map((el) =>
          el.getAttribute("aria-selected"),
        ),
      ).toEqual(["false", "true", "true"]);
    });

    it("server HTML is busy and not empty; hydration settles it with no mismatch, and the keys work", async () => {
      const ui = <Files defaultOpen={["src"]} />;
      const host = document.createElement("div");
      host.innerHTML = renderToString(ui);
      const tree = host.querySelector('[role="tree"]')!;
      expect(tree.getAttribute("aria-busy")).toBe("true");
      expect(tree.hasAttribute("data-empty")).toBe(false);
      expect(host.textContent).not.toContain("Nothing");
      const errors = vi.spyOn(console, "error");
      await hydrateFromServer(ui);
      expect(errors).not.toHaveBeenCalled();
      expect(list()).not.toHaveAttribute("aria-busy");
      expect(list()).not.toHaveAttribute("data-empty");
      expect(screen.queryByTestId("empty")).toBeNull();
      const user = setupUser();
      await user.tab();
      expect(focused()).toBe("src");
      await user.keyboard("{ArrowDown}{ArrowDown}{ArrowRight}");
      expect(row("src/lib")).toHaveAttribute("aria-expanded", "true");
    });

    it("a List with no items: not empty in the server HTML, Empty after hydration, describing the List", async () => {
      const ui = <Files nodes={[]} />;
      const host = document.createElement("div");
      host.innerHTML = renderToString(ui);
      expect(host.querySelector('[role="tree"]')!.hasAttribute("data-empty")).toBe(false);
      await hydrateFromServer(ui);
      expect(list()).toHaveAttribute("data-empty", "");
      expect(screen.getByTestId("empty")).toHaveTextContent("Nothing");
      expect(list().getAttribute("aria-describedby")).toBe(screen.getByTestId("empty").id);
    });

    describe("selective hydration of a Suspense boundary inside a Group (17.9)", () => {
      // A context change that reaches a boundary still dehydrated makes React render it on the
      // client, with its fallback: whatever changes at the first commit (a missing Label or
      // Empty, the src Row registering) must not change a context above the boundary.
      function Late({
        gate,
        label = true,
        empty = true,
      }: {
        gate: Promise<void>;
        label?: boolean;
        empty?: boolean;
      }): ReactNode {
        return (
          <Tree.Root defaultOpen={["src"]}>
            {label && <Tree.Label>Files</Tree.Label>}
            <Tree.List data-testid="list" {...(!label && { "aria-label": "Files" })}>
              <Tree.Item value="src" branch>
                <Tree.Row data-testid="row-src">src</Tree.Row>
                <Tree.Group data-testid="group-src">
                  <Suspense fallback={<Tree.Status>Loading</Tree.Status>}>
                    <Gate promise={gate}>
                      <Tree.Item value="src/a">
                        <Tree.Row data-testid="row-src/a">a</Tree.Row>
                      </Tree.Item>
                    </Gate>
                  </Suspense>
                </Tree.Group>
              </Tree.Item>
            </Tree.List>
            {empty && <Tree.Empty data-testid="empty">Nothing</Tree.Empty>}
          </Tree.Root>
        );
      }

      it.each([
        { label: true, empty: true },
        { label: false, empty: true },
        { label: true, empty: false },
        { label: false, empty: false },
      ])(
        "server items in a boundary that hydrates later (Label $label, Empty $empty): kept, busy until it hydrates, never empty",
        async (parts) => {
          const g = hydrationGate();
          const { container } = await hydrateFromServer(
            <Late gate={fulfilledPromise()} {...parts} />,
            { client: <Late gate={g.promise} {...parts} />, inAct: true },
          );
          const seen: string[] = [];
          const mo = new MutationObserver(() => {
            const tree = container.querySelector('[role="tree"]');
            if (tree?.hasAttribute("data-empty") || container.textContent?.includes("Nothing")) {
              seen.push("empty");
            }
            // The server HTML thrown away for the client fallback.
            if (container.textContent?.includes("Loading")) seen.push("fallback");
          });
          mo.observe(container, { attributes: true, childList: true, subtree: true });
          await flushTasks(2);
          expect(list()).toHaveAttribute("aria-busy", "true");
          expect(row("src/a")).toHaveAttribute("aria-level", "2");
          await act(async () => g.open());
          await flushTasks(2);
          mo.disconnect();
          expect(list()).not.toHaveAttribute("aria-busy");
          expect(seen).toEqual([]);
          // Hydrated: the item is in the sequence.
          focusRow("src");
          keyDown({ key: "ArrowDown" });
          expect(focused()).toBe("src/a");
        },
      );

      // The scan looks for the Status marker, not `role="none"`: an Item without a Row, or a
      // consumer's `role="none"` element, alone in a boundary has no registration and never will.
      it.each([
        {
          name: "an Item without a Row",
          content: (
            <Tree.Item value="lonely">
              <span>no row</span>
            </Tree.Item>
          ),
        },
        { name: "a consumer's role=none element", content: <div role="none">note</div> },
      ])(
        "$name alone in a boundary does not keep the List busy after hydration",
        async ({ content }) => {
          silenceErrors();
          const ui = (
            <Tree.Root>
              <Tree.List aria-label="Files" data-testid="list">
                <Tree.Item value="a">
                  <Tree.Row>a</Tree.Row>
                </Tree.Item>
                <Suspense fallback={<Tree.Status>Loading</Tree.Status>}>{content}</Suspense>
              </Tree.List>
            </Tree.Root>
          );
          await hydrateFromServer(ui, { inAct: true });
          await flushTasks(2);
          expect(list()).not.toHaveAttribute("aria-busy");
        },
      );

      it("a server Status fallback in a Group: the List busy in the server HTML, the Group busy once hydrated", async () => {
        const g = hydrationGate();
        const silence = vi.spyOn(console, "error").mockImplementation(() => {});
        const container = document.createElement("div");
        container.innerHTML = renderToString(<Late gate={g.promise} />);
        silence.mockRestore();
        expect(container.querySelector('[role="group"] [role="none"]')?.textContent).toBe(
          "Loading",
        );
        expect(container.querySelector('[role="tree"]')!.getAttribute("aria-busy")).toBe("true");
        document.body.append(container);
        let root!: ReturnType<typeof hydrateRoot>;
        await act(async () => {
          root = hydrateRoot(container, <Late gate={g.promise} />, {
            onRecoverableError: () => {},
          });
        });
        onCleanup(() => {
          act(() => root.unmount());
          container.remove();
        });
        await flushTasks(2);
        expect(screen.getByTestId("group-src")).toHaveAttribute("aria-busy", "true");
        expect(screen.queryByTestId("empty")).toBeNull();
        await act(async () => g.open());
        await flushTasks(2);
        expect(screen.getByTestId("group-src")).not.toHaveAttribute("aria-busy");
        expect(list()).not.toHaveAttribute("aria-busy");
        expect(row("src/a")).toBeInTheDocument();
      });
    });
  });

  // --- Opening and closing -----------------------------------------------------------------------

  describe("opening and closing (tree.md 3)", () => {
    it("the Indicator opens and closes; the Group follows; aria-expanded follows the Group", async () => {
      render(<Files />);
      const user = setupUser();
      expect(group("src")).toBeNull();
      expect(row("src")).toHaveAttribute("aria-expanded", "false");
      await user.click(ind("src"));
      expect(row("src")).toHaveAttribute("data-open", "");
      expect(ind("src")).toHaveAttribute("data-open", "");
      expect(row("src")).toHaveAttribute("aria-expanded", "true");
      expect(group("src")).toHaveAttribute("role", "group");
      expect(rows()).toContain("src/index.ts");
      await user.click(ind("src"));
      expect(group("src")).toBeNull();
      expect(row("src")).not.toHaveAttribute("data-open");
      expect(row("src")).toHaveAttribute("aria-expanded", "false");
    });

    it("the emitted open value is in the order the branches opened (conventions 3.1)", async () => {
      const action = vi.fn<OpenAction>();
      const user = setupUser();
      render(<Files defaultOpen={["docs"]} openChangeAction={action} />);
      await user.click(ind("src"));
      expect(action.mock.lastCall![0]).toEqual(["docs", "src"]);
      await user.click(ind("src/lib"));
      expect(action.mock.lastCall![0]).toEqual(["docs", "src", "src/lib"]);
      // Closed and opened again: last.
      await user.click(ind("docs"));
      await user.click(ind("docs"));
      expect(action.mock.lastCall![0]).toEqual(["src", "src/lib", "docs"]);
    });

    it("selectionMode none: a click on a branch Row opens or closes it; a leaf's click does nothing", async () => {
      const action = vi.fn<OpenAction>();
      render(<Files openChangeAction={action} />);
      const user = setupUser();
      await user.click(row("docs"));
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toEqual(["docs"]);
      expect(action.mock.calls[0]![1]).toMatchObject({
        reason: "activate",
        added: ["docs"],
        removed: [],
      });
      await user.click(row("README.md"));
      expect(action).toHaveBeenCalledTimes(1);
      await user.click(row("docs"));
      expect(action.mock.calls[1]![1]).toMatchObject({ added: [], removed: ["docs"] });
    });

    it("Enter and Space on a branch Row in none mode open and close it; on a leaf nothing, prevented", () => {
      render(<Files />);
      focusRow("docs");
      expect(keyDown({ key: "Enter" })).toBe(true);
      expect(row("docs")).toHaveAttribute("aria-expanded", "true");
      expect(keyDown({ key: " " })).toBe(true);
      expect(row("docs")).toHaveAttribute("aria-expanded", "false");
      focusRow("README.md");
      expect(keyDown({ key: "Enter" })).toBe(true);
      expect(rows()).toEqual(["src", "docs", "README.md"]);
    });

    it("the Indicator never picks, with selection on; a leaf's Indicator leaves the press to the Row", async () => {
      const open = vi.fn<OpenAction>();
      const value = vi.fn<SingleAction>();
      render(<Files selectionMode="single" openChangeAction={open} valueChangeAction={value} />);
      const user = setupUser();
      await user.click(ind("src"));
      expect(open).toHaveBeenCalledTimes(1);
      expect(value).not.toHaveBeenCalled();
      await user.click(ind("README.md"));
      expect(open).toHaveBeenCalledTimes(1);
      expect(value).toHaveBeenCalledWith("README.md", expect.anything());
    });

    it("defaultOpen; a controlled parent that adopts; one that does not rolls back", async () => {
      function Controlled({ adopt }: { adopt: boolean }) {
        const [open, setOpen] = useState<string[]>(["docs"]);
        return (
          <Files
            open={open}
            openChangeAction={(next) => {
              if (adopt) startTransition(() => setOpen(next));
            }}
          />
        );
      }
      const { unmount } = render(<Controlled adopt />);
      const user = setupUser();
      expect(group("docs")).not.toBeNull();
      await user.click(ind("src"));
      expect(group("src")).not.toBeNull();
      unmount();
      render(<Controlled adopt={false} />);
      await user.click(ind("src"));
      expect(group("src")).toBeNull();
      expect(row("src")).not.toHaveAttribute("data-open");
    });

    it("children that suspend with no boundary: data-open and data-pending at once, aria-expanded false, then the branch opens whole", async () => {
      const gate = deferred();
      let ready = false;
      function Lazy(): ReactNode {
        if (!ready) use(gate.promise);
        return (
          <Tree.Item value="docs/late">
            <Tree.Row data-testid="row-docs/late">late</Tree.Row>
          </Tree.Item>
        );
      }
      render(
        <Tree.Root>
          <Tree.List aria-label="Files" data-testid="list">
            <Tree.Item value="docs" branch>
              <Tree.Row data-testid="row-docs">docs</Tree.Row>
              <Tree.Group data-testid="group-docs">
                <Lazy />
              </Tree.Group>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      focusRow("docs");
      await act(async () => {
        keyDown({ key: "ArrowRight" });
      });
      expect(row("docs")).toHaveAttribute("data-open", "");
      expect(row("docs")).toHaveAttribute("data-pending", "");
      expect(row("docs")).toHaveAttribute("aria-expanded", "false");
      expect(group("docs")).toBeNull();
      // Forward again: nothing to walk into yet.
      keyDown({ key: "ArrowRight" });
      expect(focused()).toBe("docs");
      ready = true;
      await act(async () => gate.resolve());
      await flushTasks(2);
      expect(row("docs")).toHaveAttribute("aria-expanded", "true");
      expect(row("docs")).not.toHaveAttribute("data-pending");
      keyDown({ key: "ArrowRight" });
      expect(focused()).toBe("docs/late");
    });

    it("the Backward arrow on a branch whose open is pending closes it again (walkthrough 2)", async () => {
      const gate = deferred();
      function Lazy(): ReactNode {
        use(gate.promise);
        return null;
      }
      render(
        <Tree.Root>
          <Tree.List aria-label="Files" data-testid="list">
            <Tree.Item value="docs" branch>
              <Tree.Row data-testid="row-docs">docs</Tree.Row>
              <Tree.Group>
                <Lazy />
              </Tree.Group>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      focusRow("docs");
      await act(async () => {
        keyDown({ key: "ArrowRight" });
      });
      expect(row("docs")).toHaveAttribute("data-pending", "");
      await act(async () => {
        keyDown({ key: "ArrowLeft" });
      });
      expect(row("docs")).not.toHaveAttribute("data-open");
      expect(row("docs")).not.toHaveAttribute("data-pending");
      expect(focused()).toBe("docs");
      await act(async () => gate.resolve());
      await flushTasks(2);
      expect(row("docs")).toHaveAttribute("aria-expanded", "false");
    });

    it("children behind a Status boundary: the Group opens at once, busy; Forward reaches them once they arrive (walkthrough 1)", async () => {
      const gate = deferred();
      let ready = false;
      function Lazy(): ReactNode {
        if (!ready) use(gate.promise);
        return (
          <Tree.Item value="docs/late">
            <Tree.Row data-testid="row-docs/late">late</Tree.Row>
          </Tree.Item>
        );
      }
      render(
        <Tree.Root>
          <Tree.List aria-label="Files" data-testid="list">
            <Tree.Item value="docs" branch>
              <Tree.Row data-testid="row-docs">docs</Tree.Row>
              <Tree.Group data-testid="group-docs">
                <Suspense fallback={<Tree.Status data-testid="status">Loading</Tree.Status>}>
                  <Lazy />
                </Suspense>
              </Tree.Group>
            </Tree.Item>
            <Tree.Item value="next">
              <Tree.Row data-testid="row-next">next</Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      focusRow("docs");
      await act(async () => {
        keyDown({ key: "ArrowRight" });
      });
      expect(row("docs")).toHaveAttribute("aria-expanded", "true");
      expect(group("docs")).toHaveAttribute("aria-busy", "true");
      expect(screen.getByTestId("status")).toHaveAttribute("role", "none");
      // Loading is per container: the List is not busy.
      expect(list()).not.toHaveAttribute("aria-busy");
      // An open branch with no child item yet: Forward stays (not to the next item).
      keyDown({ key: "ArrowRight" });
      expect(focused()).toBe("docs");
      ready = true;
      await act(async () => gate.resolve());
      await flushTasks(2);
      expect(group("docs")).not.toHaveAttribute("aria-busy");
      keyDown({ key: "ArrowRight" });
      expect(focused()).toBe("docs/late");
    });

    it("a rejected open rolls the Row back and is reported", async () => {
      const errors = errorProbe();
      const d = deferred();
      render(
        <ErrorWatch probe={errors}>
          <Files openChangeAction={() => d.promise} />
        </ErrorWatch>,
      );
      await setupUser().click(ind("docs"));
      expect(row("docs")).toHaveAttribute("data-open", "");
      expectPending(list());
      await act(async () => d.reject(new Error("no")));
      await flushTasks(2);
      expectReported(errors, expect.objectContaining({ message: "no" }));
      expect(errors.reported.mock.calls[0]![1]).toEqual({ component: "Tree", scope: [] });
      expect(row("docs")).not.toHaveAttribute("data-open");
      expectNotPending(list());
    });

    it("open and select are independent dispatches with independent rollbacks (walkthrough 6)", async () => {
      const openD = deferred();
      const valueD = deferred();
      render(
        <Files
          selectionMode="single"
          openChangeAction={() => openD.promise}
          valueChangeAction={async (_next, details) => {
            await valueD.promise.catch(() => details.reject());
          }}
        />,
      );
      const user = setupUser();
      await user.click(ind("docs"));
      await user.click(row("README.md"));
      expect(row("docs")).toHaveAttribute("data-open", "");
      expect(row("README.md")).toHaveAttribute("aria-selected", "true");
      await act(async () => valueD.reject(new Error("no")));
      await act(async () => openD.resolve());
      await flushTasks(2);
      expect(row("README.md")).toHaveAttribute("aria-selected", "false");
      expect(row("docs")).toHaveAttribute("aria-expanded", "true");
    });
  });

  // --- keepMounted -------------------------------------------------------------------------------

  describe("keepMounted (conventions 3.7)", () => {
    it("closed children stay in a hidden Activity, are not items, and keep their state", async () => {
      function Counter(): ReactNode {
        const [n, setN] = useState(0);
        return (
          <button type="button" data-testid="counter" onClick={() => setN(n + 1)}>
            {n}
          </button>
        );
      }
      render(
        <Tree.Root>
          <Tree.List aria-label="Files" data-testid="list">
            <Tree.Item value="a" branch>
              <Tree.Row data-testid="row-a">
                <Tree.Indicator data-testid="ind-a" />a
              </Tree.Row>
              <Tree.Group keepMounted data-testid="group-a">
                <Tree.Item value="a/1">
                  <Tree.Row data-testid="row-a/1">a1</Tree.Row>
                </Tree.Item>
                <Counter />
              </Tree.Group>
            </Tree.Item>
            <Tree.Item value="b">
              <Tree.Row data-testid="row-b">b</Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      expect(group("a")).not.toBeNull();
      expect(group("a")).not.toBeVisible();
      expect(row("a")).toHaveAttribute("aria-expanded", "false");
      focusRow("a");
      keyDown({ key: "ArrowDown" });
      expect(focused()).toBe("b");
      const user = setupUser();
      await user.click(ind("a"));
      expect(group("a")).toBeVisible();
      await user.click(screen.getByTestId("counter"));
      expect(screen.getByTestId("counter")).toHaveTextContent("1");
      await user.click(ind("a"));
      await user.click(ind("a"));
      expect(screen.getByTestId("counter")).toHaveTextContent("1");
      focusRow("a");
      keyDown({ key: "ArrowDown" });
      expect(focused()).toBe("a/1");
    });
  });

  // --- Keys -------------------------------------------------------------------------------------

  describe("keys (tree.md 5, collection.md 17.7)", () => {
    const allOpen = ["src", "src/lib", "docs"];

    it("Down / Up walk the shown items across levels; Home / End", () => {
      render(<Files defaultOpen={allOpen} />);
      focusRow("src");
      const path: (string | null)[] = [];
      for (let i = 0; i < 8; i++) {
        expect(keyDown({ key: "ArrowDown" })).toBe(true);
        path.push(focused());
      }
      expect(path).toEqual([
        "src/index.ts",
        "src/lib",
        "src/lib/a.ts",
        "src/lib/b.ts",
        "src/util.ts",
        "docs",
        "docs/intro.md",
        "README.md",
      ]);
      // No loop by default.
      keyDown({ key: "ArrowDown" });
      expect(focused()).toBe("README.md");
      keyDown({ key: "ArrowUp" });
      expect(focused()).toBe("docs/intro.md");
      keyDown({ key: "Home" });
      expect(focused()).toBe("src");
      keyDown({ key: "ArrowUp" });
      expect(focused()).toBe("src");
      keyDown({ key: "End" });
      expect(focused()).toBe("README.md");
    });

    it("loop wraps; PageDown / PageUp move ten, clamped", () => {
      render(<Files defaultOpen={allOpen} loop />);
      focusRow("README.md");
      keyDown({ key: "ArrowDown" });
      expect(focused()).toBe("src");
      keyDown({ key: "ArrowUp" });
      expect(focused()).toBe("README.md");
      keyDown({ key: "PageUp" });
      expect(focused()).toBe("src");
      keyDown({ key: "PageDown" });
      expect(focused()).toBe("README.md");
    });

    it("Forward: a closed branch opens; an open one moves to its first child; a leaf does nothing", () => {
      render(<Files />);
      focusRow("src");
      expect(keyDown({ key: "ArrowRight" })).toBe(true);
      expect(row("src")).toHaveAttribute("aria-expanded", "true");
      expect(focused()).toBe("src");
      keyDown({ key: "ArrowRight" });
      expect(focused()).toBe("src/index.ts");
      expect(keyDown({ key: "ArrowRight" })).toBe(true);
      expect(focused()).toBe("src/index.ts");
    });

    it("Backward: an open branch closes; otherwise to the parent; nothing at the top level", () => {
      render(<Files defaultOpen={allOpen} />);
      focusRow("src/lib/b.ts");
      keyDown({ key: "ArrowLeft" });
      expect(focused()).toBe("src/lib");
      keyDown({ key: "ArrowLeft" });
      expect(row("src/lib")).toHaveAttribute("aria-expanded", "false");
      expect(focused()).toBe("src/lib");
      keyDown({ key: "ArrowLeft" });
      expect(focused()).toBe("src");
      focusRow("README.md");
      expect(keyDown({ key: "ArrowLeft" })).toBe(true);
      expect(focused()).toBe("README.md");
    });

    it("rtl mirrors the horizontal arrows", () => {
      render(
        <div style={{ direction: "rtl" }}>
          <Files />
        </div>,
      );
      focusRow("src");
      keyDown({ key: "ArrowLeft" });
      expect(row("src")).toHaveAttribute("aria-expanded", "true");
      keyDown({ key: "ArrowLeft" });
      expect(focused()).toBe("src/index.ts");
      keyDown({ key: "ArrowRight" });
      expect(focused()).toBe("src");
      keyDown({ key: "ArrowRight" });
      expect(row("src")).toHaveAttribute("aria-expanded", "false");
    });

    it("`*` opens every closed, enabled sibling branch in one dispatch; not a typeahead character", () => {
      const action = vi.fn<OpenAction>();
      render(
        <Files
          defaultOpen={["src"]}
          openChangeAction={action}
          nodes={[
            ...FILES,
            { value: "tests", name: "tests", children: [{ value: "tests/a", name: "a" }] },
            { value: "build", name: "build", children: [{ value: "build/a", name: "a" }] },
          ]}
          disabledItems={["build"]}
        />,
      );
      focusRow("README.md");
      expect(keyDown({ key: "*" })).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
      // src is open already; build is disabled; README.md is a leaf.
      expect(action.mock.calls[0]![1]).toMatchObject({ added: ["docs", "tests"], removed: [] });
      expect(focused()).toBe("README.md");
    });

    it("`*` with nothing to open dispatches nothing; a nested `*` opens that level only", () => {
      const action = vi.fn<OpenAction>();
      render(<Files defaultOpen={["src", "docs"]} openChangeAction={action} />);
      focusRow("docs");
      keyDown({ key: "*" });
      expect(action).not.toHaveBeenCalled();
      focusRow("src/index.ts");
      keyDown({ key: "*" });
      expect(action.mock.calls[0]![1]).toMatchObject({ added: ["src/lib"] });
    });

    it("typeahead over the shown items, the Indicator's text left out; it moves focus only", () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      onCleanup(() => vi.useRealTimers());
      const action = vi.fn<SingleAction>();
      render(<Files selectionMode="single" defaultOpen={["src"]} valueChangeAction={action} />);
      focusRow("src");
      keyDown({ key: "u" });
      expect(focused()).toBe("src/util.ts");
      vi.advanceTimersByTime(TYPEAHEAD_RESET_MS + 1);
      keyDown({ key: "d" });
      expect(focused()).toBe("docs");
      vi.advanceTimersByTime(TYPEAHEAD_RESET_MS + 1);
      // a.ts is inside the closed src/lib: not shown, not reached.
      keyDown({ key: "a" });
      expect(focused()).toBe("docs");
      vi.advanceTimersByTime(TYPEAHEAD_RESET_MS + 1);
      // ">" is the Indicator's (aria-hidden) text: no Row's name starts with it.
      keyDown({ key: ">" });
      expect(focused()).toBe("docs");
      expect(action).not.toHaveBeenCalled();
    });

    it("modifier keys are left alone; Tab and Escape are not handled", () => {
      render(<Files />);
      focusRow("src");
      expect(keyDown({ key: "ArrowDown", altKey: true })).toBe(false);
      expect(keyDown({ key: "ArrowRight", ctrlKey: true })).toBe(false);
      expect(keyDown({ key: "Escape" })).toBe(false);
      expect(keyDown({ key: "Tab" })).toBe(false);
      expect(focused()).toBe("src");
      expect(row("src")).toHaveAttribute("aria-expanded", "false");
    });

    it("a consumer's preventDefault on a Row opts the key out", () => {
      render(
        <Tree.Root>
          <Tree.List aria-label="Files">
            <Tree.Item value="a" branch>
              <Tree.Row data-testid="row-a" onKeyDown={(e) => e.preventDefault()}>
                a
              </Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      focusRow("a");
      keyDown({ key: "ArrowRight" });
      expect(row("a")).toHaveAttribute("aria-expanded", "false");
    });

    it("disabled items are reached by every move key", () => {
      render(<Files disabledItems={["docs"]} />);
      focusRow("src");
      keyDown({ key: "ArrowDown" });
      expect(focused()).toBe("docs");
      keyDown({ key: "ArrowDown" });
      expect(focused()).toBe("README.md");
    });
  });

  // --- Selection --------------------------------------------------------------------------------

  describe("selection (tree.md 4, collection.md 17.6)", () => {
    it("single: a click on a branch Row picks it and does not open it; picking the selected item does nothing", async () => {
      const open = vi.fn<OpenAction>();
      const action = vi.fn<SingleAction>();
      render(<Files selectionMode="single" openChangeAction={open} valueChangeAction={action} />);
      const user = setupUser();
      await user.click(row("src"));
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBe("src");
      expect({ ...action.mock.calls[0]![1] }).toEqual({ reason: "activate" });
      expect(open).not.toHaveBeenCalled();
      expect(row("src")).toHaveAttribute("aria-selected", "true");
      expect(row("src")).toHaveAttribute("data-selected", "");
      await user.click(row("src"));
      expect(action).toHaveBeenCalledTimes(1);
      focusRow("docs");
      keyDown({ key: "Enter" });
      expect(action).toHaveBeenCalledTimes(2);
      expect(row("docs")).toHaveAttribute("aria-expanded", "false");
    });

    it("multiple: a click toggles; Shift+ArrowDown extends across levels; back towards the anchor shrinks", async () => {
      const action = vi.fn<MultiAction>();
      render(
        <Files
          selectionMode="multiple"
          defaultOpen={["src", "src/lib"]}
          valueChangeAction={action}
        />,
      );
      const user = setupUser();
      await user.click(row("src/index.ts"));
      expect(selected()).toEqual(["src/index.ts"]);
      await user.keyboard("{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}");
      expect(selected()).toEqual(["src/index.ts", "src/lib", "src/lib/a.ts", "src/lib/b.ts"]);
      expect(focused()).toBe("src/lib/b.ts");
      await user.keyboard("{Shift>}{ArrowUp}{/Shift}");
      expect(selected()).toEqual(["src/index.ts", "src/lib", "src/lib/a.ts"]);
      const last = action.mock.calls.at(-1)![1];
      expect(last.added).toEqual([]);
      expect(last.removed).toEqual(["src/lib/b.ts"]);
      expect("valid" in last).toBe(false);
    });

    it("multiple: the emitted value keeps its own order, picks appended (conventions 3.1)", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      render(
        <Files selectionMode="multiple" defaultValue={["README.md"]} valueChangeAction={action} />,
      );
      await user.click(row("docs"));
      expect(action.mock.lastCall![0]).toEqual(["README.md", "docs"]);
      await user.click(row("src"));
      expect(action.mock.lastCall![0]).toEqual(["README.md", "docs", "src"]);
      await user.click(row("docs"));
      expect(action.mock.lastCall![0]).toEqual(["README.md", "src"]);
    });

    it("Shift+click ranges across levels; a closed branch's items are not in it", async () => {
      render(<Files selectionMode="multiple" defaultOpen={["src"]} />);
      const user = setupUser();
      await user.click(row("src/index.ts"));
      await user.keyboard("{Shift>}");
      await user.click(row("docs"));
      await user.keyboard("{/Shift}");
      expect(selected()).toEqual(["src/index.ts", "src/lib", "src/util.ts", "docs"]);
      await user.click(ind("src/lib"));
      expect(row("src/lib/a.ts")).toHaveAttribute("aria-selected", "false");
    });

    it("Shift+Space ranges to the focused item; a Shift+press starts no text selection", () => {
      render(<Files selectionMode="multiple" />);
      focusRow("src");
      keyDown({ key: " " });
      focusRow("README.md");
      keyDown({ key: " ", shiftKey: true });
      expect(selected()).toEqual(["src", "docs", "README.md"]);
      expect(fireEvent.mouseDown(row("docs"), { shiftKey: true, button: 0 })).toBe(false);
      expect(focused()).toBe("docs");
    });

    it("Ctrl+A selects every enabled mounted item, again deselects them; disabled ones are left", () => {
      const action = vi.fn<MultiAction>();
      render(
        <Files
          selectionMode="multiple"
          defaultOpen={["docs"]}
          disabledItems={["README.md"]}
          valueChangeAction={action}
        />,
      );
      focusRow("src");
      expect(keyDown({ key: "a", ctrlKey: true })).toBe(true);
      expect(selected()).toEqual(["src", "docs", "docs/intro.md"]);
      expect(action).toHaveBeenCalledTimes(1);
      keyDown({ key: "a", metaKey: true });
      expect(selected()).toEqual([]);
    });

    it("Ctrl+A is not taken in single or none mode", () => {
      render(<Files selectionMode="single" />);
      focusRow("src");
      expect(keyDown({ key: "a", ctrlKey: true })).toBe(false);
    });

    it("a selected item stays selected when its branch closes, and comes back selected", async () => {
      const action = vi.fn<SingleAction>();
      render(<Files selectionMode="single" defaultOpen={["docs"]} valueChangeAction={action} />);
      const user = setupUser();
      await user.click(row("docs/intro.md"));
      await user.click(ind("docs"));
      expect(queryRow("docs/intro.md")).toBeNull();
      expect(action).toHaveBeenCalledTimes(1);
      await user.click(ind("docs"));
      expect(row("docs/intro.md")).toHaveAttribute("aria-selected", "true");
    });

    it("selectionMode none: no aria-selected, no data-selected", async () => {
      render(<Files />);
      await setupUser().click(row("README.md"));
      expect(row("README.md")).not.toHaveAttribute("aria-selected");
      expect(row("README.md")).not.toHaveAttribute("data-selected");
    });

    it("data-pending on the Row whose selection is changing, not on the others", async () => {
      const d = deferred();
      render(<Files selectionMode="single" valueChangeAction={() => d.promise} />);
      await setupUser().click(row("docs"));
      expectPending(row("docs"));
      expectNotPending(row("src"));
      expectPending(list());
      expectPending(screen.getByTestId("label"));
      await act(async () => d.resolve());
      expectNotPending(row("docs"));
    });
  });

  // --- Disabled ---------------------------------------------------------------------------------

  describe("disabled (tree.md 3)", () => {
    it("a disabled Item: no open, close or pick; reachable; an open disabled branch's children reachable", async () => {
      const open = vi.fn<OpenAction>();
      const value = vi.fn<MultiAction>();
      render(
        <Files
          selectionMode="multiple"
          defaultOpen={["docs"]}
          disabledItems={["src", "docs"]}
          openChangeAction={open}
          valueChangeAction={value}
        />,
      );
      const user = setupUser();
      expect(row("src")).toHaveAttribute("aria-disabled", "true");
      expect(row("src")).toHaveAttribute("data-disabled", "");
      await user.click(ind("src"));
      await user.click(row("src"));
      focusRow("src");
      keyDown({ key: "ArrowRight" });
      keyDown({ key: " " });
      keyDown({ key: "*" });
      expect(open).not.toHaveBeenCalled();
      expect(value).not.toHaveBeenCalled();
      // The open disabled branch cannot close: Backward moves to its parent (none here).
      focusRow("docs");
      keyDown({ key: "ArrowLeft" });
      expect(row("docs")).toHaveAttribute("aria-expanded", "true");
      keyDown({ key: "ArrowRight" });
      expect(focused()).toBe("docs/intro.md");
      keyDown({ key: "ArrowLeft" });
      expect(focused()).toBe("docs");
      expect(open).not.toHaveBeenCalled();
    });

    it("a disabled Root: nothing dispatches, the items stay reachable", async () => {
      const open = vi.fn<OpenAction>();
      const value = vi.fn<SingleAction>();
      render(
        <Files selectionMode="single" disabled openChangeAction={open} valueChangeAction={value} />,
      );
      expect(list()).toHaveAttribute("aria-disabled", "true");
      expect(list()).toHaveAttribute("data-disabled", "");
      expect(row("src")).toHaveAttribute("aria-disabled", "true");
      const user = setupUser();
      await user.tab();
      expect(focused()).toBe("src");
      await user.keyboard("{ArrowRight}{ArrowDown}{Enter}*");
      expect(focused()).toBe("docs");
      await user.click(ind("src"));
      await user.click(row("docs"));
      expect(open).not.toHaveBeenCalled();
      expect(value).not.toHaveBeenCalled();
    });
  });

  // --- Focus --------------------------------------------------------------------------------------

  describe("focus (collection.md 17.4)", () => {
    it("one Tab stop: Tab reaches the first enabled item; Shift+Tab from a Row leaves; the List's tabindex follows", async () => {
      render(
        <>
          <button type="button" data-testid="before">
            before
          </button>
          <Files disabledItems={["src"]} />
          <button type="button" data-testid="after">
            after
          </button>
        </>,
      );
      const user = setupUser();
      await user.click(screen.getByTestId("before"));
      await user.tab();
      expect(focused()).toBe("docs");
      expect(list()).toHaveAttribute("tabindex", "-1");
      await user.tab();
      expect(document.activeElement).toBe(screen.getByTestId("after"));
      expect(list()).toHaveAttribute("tabindex", "0");
      await user.tab({ shift: true });
      // The last-focused item.
      expect(focused()).toBe("docs");
      await user.tab({ shift: true });
      expect(document.activeElement).toBe(screen.getByTestId("before"));
    });

    it("the entry item: the selected one (single), the first selected in document order (multiple)", async () => {
      const { unmount } = render(<Files selectionMode="single" defaultValue="README.md" />);
      const user = setupUser();
      await user.tab();
      expect(focused()).toBe("README.md");
      unmount();
      render(<Files selectionMode="multiple" defaultValue={["README.md", "docs"]} />);
      await user.tab();
      expect(focused()).toBe("docs");
    });

    it("the Label's click focuses the List, which hands focus on", async () => {
      render(<Files />);
      await setupUser().click(screen.getByTestId("label"));
      expect(focused()).toBe("src");
    });

    it("an empty List keeps focus; an item that registers then takes it", () => {
      function Later({ items }: { items: readonly FileNode[] }) {
        return <Files nodes={items} />;
      }
      const { rerender } = render(<Later items={[]} />);
      act(() => list().focus());
      expect(focused()).toBe("list");
      rerender(<Later items={FILES} />);
      expect(focused()).toBe("src");
    });
  });

  describe("focus repair (collection.md 17.5 rule 4)", () => {
    function Controlled({ open, hide }: { open: string[]; hide?: string[] }) {
      return <Files open={open} {...(hide !== undefined && { hide })} />;
    }

    it("a branch closes around focus (a controlled parent): focus lands on the closed branch's Row, in one move", () => {
      const { rerender } = render(<Controlled open={["src", "src/lib"]} />);
      focusRow("src/lib/a.ts");
      const rec = recordFocusIns();
      rerender(<Controlled open={["src"]} />);
      rec.stop();
      expect(focused()).toBe("src/lib");
      expect(rec.ins).toEqual(["list", "row-src/lib"]);
    });

    it("several levels close at once: the outermost closed branch", () => {
      const { rerender } = render(<Controlled open={["src", "src/lib"]} />);
      focusRow("src/lib/b.ts");
      rerender(<Controlled open={[]} />);
      expect(focused()).toBe("src");
    });

    it("a press on an ancestor's Indicator closes the subtree around focus", () => {
      render(<Files defaultOpen={["src", "src/lib"]} />);
      focusRow("src/lib/a.ts");
      // A synthetic click: focus does not move with it, as with a pointer whose press focused nothing.
      fireEvent.click(ind("src"));
      expect(focused()).toBe("src");
    });

    it("the focused item removed by the consumer: next sibling, else previous sibling, else parent, else the List", () => {
      const { rerender } = render(<Controlled open={["src", "src/lib"]} />);
      focusRow("src/lib");
      rerender(<Controlled open={["src", "src/lib"]} hide={["src/lib"]} />);
      expect(focused()).toBe("src/util.ts");
      rerender(<Controlled open={["src", "src/lib"]} hide={["src/lib", "src/util.ts"]} />);
      expect(focused()).toBe("src/index.ts");
      rerender(
        <Controlled open={["src", "src/lib"]} hide={["src/lib", "src/util.ts", "src/index.ts"]} />,
      );
      expect(focused()).toBe("src");
      rerender(<Controlled open={[]} hide={["src", "docs", "README.md"]} />);
      expect(focused()).toBe("list");
    });

    it("a removed branch with focus deep inside: the branch's next sibling, not a deeper unrelated item", () => {
      const { rerender } = render(<Controlled open={["src", "src/lib", "docs"]} />);
      focusRow("src/lib/a.ts");
      const rec = recordFocusIns();
      rerender(<Controlled open={["src", "src/lib", "docs"]} hide={["src"]} />);
      rec.stop();
      expect(focused()).toBe("docs");
      expect(rec.ins).toEqual(["list", "row-docs"]);
    });

    it("keepMounted: a branch hidden around focus repairs to its Row", async () => {
      render(<Files defaultOpen={["src"]} keepMounted />);
      focusRow("src/util.ts");
      fireEvent.click(ind("src"));
      await flushTasks(1);
      expect(focused()).toBe("src");
    });

    it("an item that comes back takes no focus", () => {
      const { rerender } = render(<Controlled open={["src"]} />);
      focusRow("docs");
      rerender(<Controlled open={["src"]} hide={["src/util.ts"]} />);
      rerender(<Controlled open={["src"]} />);
      expect(focused()).toBe("docs");
    });

    it("an unmounting Tree repairs nothing", () => {
      const { unmount } = render(<Files />);
      focusRow("docs");
      unmount();
      expect(document.activeElement).toBe(document.body);
    });
  });

  // --- Links ------------------------------------------------------------------------------------

  describe("link Rows (tree.md 7)", () => {
    function Nav({ openChangeAction }: { openChangeAction?: OpenAction }) {
      return (
        <Tree.Root
          defaultOpen={["guide"]}
          {...(openChangeAction !== undefined && { openChangeAction })}
        >
          <Tree.List aria-label="Docs" data-testid="list">
            <Tree.Item value="guide" branch>
              <Tree.Row data-testid="row-guide" render={<a href="#guide" />}>
                <Tree.Indicator data-testid="ind-guide" />
                Guide
              </Tree.Row>
              <Tree.Group>
                <Tree.Item value="intro">
                  <Tree.Row
                    data-testid="row-intro"
                    render={<a href="#intro" aria-current="page" />}
                  >
                    Intro
                  </Tree.Row>
                </Tree.Item>
              </Tree.Group>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>
      );
    }

    it("renders a[role=treeitem]; a click is not prevented and dispatches nothing", () => {
      const action = vi.fn<OpenAction>();
      render(<Nav openChangeAction={action} />);
      expect(row("guide").tagName).toBe("A");
      expect(row("guide")).toHaveAttribute("role", "treeitem");
      expect(row("intro")).toHaveAttribute("aria-current", "page");
      expect(fireEvent.click(row("guide"))).toBe(true);
      expect(action).not.toHaveBeenCalled();
    });

    it("Enter is left to the browser; Space clicks the link", () => {
      const action = vi.fn<OpenAction>();
      render(<Nav openChangeAction={action} />);
      const clicks = vi.fn((e: MouseEvent) => e.preventDefault());
      row("intro").addEventListener("click", clicks);
      focusRow("intro");
      expect(keyDown({ key: "Enter" })).toBe(false);
      expect(clicks).not.toHaveBeenCalled();
      expect(keyDown({ key: " " })).toBe(true);
      expect(clicks).toHaveBeenCalledTimes(1);
      expect(action).not.toHaveBeenCalled();
    });

    it("a link branch opens and closes through its Indicator (the link is not followed) and the arrows", () => {
      const action = vi.fn<OpenAction>();
      render(<Nav openChangeAction={action} />);
      expect(fireEvent.click(ind("guide"))).toBe(false);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![1]).toMatchObject({ removed: ["guide"] });
      focusRow("guide");
      keyDown({ key: "ArrowRight" });
      expect(action).toHaveBeenCalledTimes(2);
      expect(action.mock.calls[1]![1]).toMatchObject({ added: ["guide"] });
    });

    it("a disabled link Row (its Item's or the Root's) does not navigate: its click is cancelled", () => {
      const { unmount } = render(
        <Tree.Root disabled>
          <Tree.List aria-label="Docs">
            <Tree.Item value="a">
              <Tree.Row data-testid="row-a" render={<a href="#a" />}>
                A
              </Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      expect(fireEvent.click(row("a"))).toBe(false);
      unmount();
      render(
        <Tree.Root>
          <Tree.List aria-label="Docs">
            <Tree.Item value="b" disabled>
              <Tree.Row data-testid="row-b" render={<a href="#b" />}>
                B
              </Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      expect(row("b")).toHaveAttribute("aria-disabled", "true");
      expect(fireEvent.click(row("b"))).toBe(false);
    });

    it("a link Row with selection on warns", async () => {
      const errors = silenceErrors();
      render(
        <Tree.Root selectionMode="single">
          <Tree.List aria-label="Docs">
            <Tree.Item value="a">
              <Tree.Row render={<a href="#a" />}>A</Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      await act(async () => {});
      expect(messages(errors).some((m) => m.startsWith("Tree.Row: a link Row"))).toBe(true);
    });
  });

  // --- Memoized views -----------------------------------------------------------------------------

  describe("memoized views (collection.md 17.8, tree.md 11)", () => {
    it("a pick renders the content of the changed Rows only; an arrow key renders none", async () => {
      const rendered: string[] = [];
      render(
        <Files
          selectionMode="multiple"
          defaultOpen={["src", "docs"]}
          onRowRender={(v) => rendered.push(v)}
        />,
      );
      const user = setupUser();
      rendered.length = 0;
      await user.click(row("src/util.ts"));
      expect(new Set(rendered)).toEqual(new Set(["src/util.ts"]));
      rendered.length = 0;
      await user.keyboard("{ArrowDown}{ArrowDown}");
      expect(rendered).toEqual([]);
    });

    it("an open renders the opened Row and its new children only", async () => {
      const rendered: string[] = [];
      render(<Files defaultOpen={["src"]} onRowRender={(v) => rendered.push(v)} />);
      rendered.length = 0;
      await setupUser().click(ind("docs"));
      expect(new Set(rendered)).toEqual(new Set(["docs", "docs/intro.md"]));
    });
  });

  // --- State and parts ----------------------------------------------------------------------------

  describe("state and parts", () => {
    it("Root children as a function of state: open (optimistic), value, pending", async () => {
      const d = deferred();
      render(
        <Tree.Root selectionMode="multiple" defaultValue={["a"]} openChangeAction={() => d.promise}>
          {(state) => (
            <>
              <output data-testid="state">{JSON.stringify(state)}</output>
              <Tree.List aria-label="Files">
                <Tree.Item value="a" branch>
                  <Tree.Row data-testid="row-a">
                    <Tree.Indicator data-testid="ind-a" />a
                  </Tree.Row>
                </Tree.Item>
              </Tree.List>
            </>
          )}
        </Tree.Root>,
      );
      expect(JSON.parse(screen.getByTestId("state").textContent!)).toEqual({
        open: [],
        value: ["a"],
        pending: false,
        disabled: false,
      });
      await setupUser().click(screen.getByTestId("ind-a"));
      expect(JSON.parse(screen.getByTestId("state").textContent!)).toMatchObject({
        open: ["a"],
        pending: true,
      });
      await act(async () => d.resolve());
    });

    it("Row and Item state: level and branch for styling; Indicator state", () => {
      render(
        <Tree.Root defaultOpen={["a"]}>
          <Tree.List aria-label="Files">
            <Tree.Item value="a" branch className={(s) => `item-${s.level}-${s.branch}`}>
              <Tree.Row
                data-testid="row-a"
                className={(s) => `l${s.level} ${s.open ? "open" : "closed"}`}
              >
                <Tree.Indicator data-testid="ind-a" className={(s) => String(s.open)} />a
              </Tree.Row>
              <Tree.Group className={(s) => (s.open ? "shown" : "hidden")} data-testid="group-a">
                <Tree.Item value="a/b" data-testid="item-a/b" className={(s) => `item-${s.level}`}>
                  <Tree.Row
                    data-testid="row-a/b"
                    style={({ level }) => ({ paddingLeft: level * 16 })}
                  >
                    <Tree.Indicator data-testid="ind-a/b" className={(s) => String(s.branch)} />b
                  </Tree.Row>
                </Tree.Item>
              </Tree.Group>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      expect(row("a")).toHaveClass("l1", "open");
      expect(ind("a")).toHaveClass("true");
      expect(group("a")).toHaveClass("shown");
      expect(screen.getByTestId("item-a/b")).toHaveClass("item-2");
      expect(row("a/b").style.paddingLeft).toBe("32px");
      expect(ind("a/b")).toHaveClass("false");
    });

    it("a Status outside the List is role=status and marks nothing", () => {
      render(
        <Tree.Root>
          <Tree.Status data-testid="status">Loading</Tree.Status>
          <Tree.List aria-label="Files" data-testid="list" />
        </Tree.Root>,
      );
      expect(screen.getByTestId("status")).toHaveAttribute("role", "status");
    });
  });

  // --- Dev warnings -------------------------------------------------------------------------------

  describe("dev warnings and errors", () => {
    it("a duplicate value", () => {
      const errors = silenceErrors();
      render(
        <Tree.Root>
          <Tree.List aria-label="Dup">
            <Tree.Item value="a">
              <Tree.Row>A</Tree.Row>
            </Tree.Item>
            <Tree.Item value="a">
              <Tree.Row>A again</Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      expect(messages(errors).some((m) => m.includes("two items have the value"))).toBe(true);
    });

    it("a Row outside an Item, an Indicator outside a Row, a Group outside an Item throw", () => {
      silenceErrors();
      const tree = (node: ReactNode) => (
        <Tree.Root>
          <Tree.List aria-label="Files">{node}</Tree.List>
        </Tree.Root>
      );
      expect(() => render(tree(<Tree.Row>A</Tree.Row>))).toThrow(
        "Tree.Row must be rendered inside a Tree.Item.",
      );
      expect(() => render(tree(<Tree.Indicator />))).toThrow(
        "Tree.Indicator must be rendered inside a Tree.Row.",
      );
      expect(() => render(tree(<Tree.Group />))).toThrow(
        "Tree.Group must be rendered inside a Tree.Item.",
      );
      expect(() => render(<Tree.List aria-label="Files" />)).toThrow(
        "Tree.List must be rendered inside a Tree.Root.",
      );
    });

    it("an Item outside a List warns", () => {
      const errors = silenceErrors();
      render(
        <Tree.Root>
          <Tree.Item value="a">
            <Tree.Row>A</Tree.Row>
          </Tree.Item>
        </Tree.Root>,
      );
      expect(messages(errors).some((m) => m.startsWith("Tree.Item: rendered outside"))).toBe(true);
    });

    it("a Group in an Item without branch warns and renders nothing", () => {
      const errors = silenceErrors();
      render(
        <Tree.Root>
          <Tree.List aria-label="Files">
            <Tree.Item value="a">
              <Tree.Row>A</Tree.Row>
              <Tree.Group data-testid="group-a">
                <Tree.Item value="a/b">
                  <Tree.Row>B</Tree.Row>
                </Tree.Item>
              </Tree.Group>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      expect(group("a")).toBeNull();
      expect(messages(errors).some((m) => m.startsWith("Tree.Group: rendered in a"))).toBe(true);
    });

    it("an Empty inside the List warns", () => {
      const errors = silenceErrors();
      render(
        <Tree.Root>
          <Tree.List aria-label="Files">
            <Tree.Empty>Nothing</Tree.Empty>
          </Tree.List>
        </Tree.Root>,
      );
      expect(messages(errors).some((m) => m.startsWith("Tree.Empty: rendered inside"))).toBe(true);
    });

    it("a List without an accessible name warns", async () => {
      const errors = silenceErrors();
      render(
        <Tree.Root>
          <Tree.List>
            <Tree.Item value="a">
              <Tree.Row>A</Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      await act(async () => {});
      expect(messages(errors).some((m) => m.startsWith("Tree.List: the tree has no"))).toBe(true);
    });

    it("`selectionMode` changed after mount: warned, the mount-time mode stays", () => {
      const errors = silenceErrors();
      const { rerender } = render(
        <Tree.Root>
          <Tree.List aria-label="A" data-testid="list" />
        </Tree.Root>,
      );
      rerender(
        <Tree.Root selectionMode="multiple">
          <Tree.List aria-label="A" data-testid="list" />
        </Tree.Root>,
      );
      expect(messages(errors).some((m) => m.startsWith("Tree.Root: `selectionMode` changed"))).toBe(
        true,
      );
      expect(list()).not.toHaveAttribute("aria-multiselectable");
    });
  });
});
