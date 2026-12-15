// Tree in the three engines (design/components/tree.md 11, the browser rows of the Tree test plan
// in design/CHANGELOG.md "2026-12-13, #319: Tree (design)"): the List's hand-over and
// `:focus-visible`, Shift+Tab out of a Row, scrolling with `block: "nearest"`, the focus repair on
// a collapse before the next frame (also through a hidden `<Activity>`), link Rows (Enter follows
// the link), the accessibility tree (Chromium), the Group's `transition` (enter and exit in the
// commit that shows or hides it, with an action and on the urgent path), the unrelated-update
// rows (testing.md 10.1), axe, and the script-time budget of about 3,000 items.
import { act, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { axNodeOf, axProperty } from "../__tests__/ax-tree.js";
import { axeViolations } from "../__tests__/axe.js";
import {
  addStyle,
  imageGenerated,
  leaveActEnvironment,
  spyViewTransitions,
  unrelatedUpdateRows,
  viewTransitionFinished,
} from "../__tests__/browser-helpers.js";
import type { UnrelatedUpdateHarnessProps } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { browserName, supportsFocusVisibleOption } from "../__tests__/engine.js";
import {
  Gate,
  deferred,
  fulfilledPromise,
  hydrateFromServer,
  hydrationGate,
} from "../__tests__/helpers.js";
import { Tree } from "./index.js";
import type { TreeRootProps } from "./index.js";

const byId = (id: string) => screen.getByTestId(id);
const row = (v: string) => byId(`row-${v}`);
const ind = (v: string) => byId(`ind-${v}`);
const group = (v: string) => screen.queryByTestId(`group-${v}`);
const list = () => screen.getByRole("tree");
const active = () => document.activeElement;
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

interface Node {
  readonly value: string;
  readonly children?: readonly Node[];
}

const leaves = (prefix: string, n: number): Node[] =>
  Array.from({ length: n }, (_, i) => ({ value: `${prefix}/${i + 1}` }));
const FOLDERS: readonly Node[] = Array.from({ length: 8 }, (_, i) => ({
  value: `f${i + 1}`,
  children: leaves(`f${i + 1}`, 5),
}));

function Nodes({
  nodes,
  transition,
  keepMounted,
}: {
  nodes: readonly Node[];
  transition?: string;
  keepMounted?: boolean;
}): ReactNode {
  return nodes.map((node) => (
    <Tree.Item key={node.value} value={node.value} branch={node.children !== undefined}>
      <Tree.Row data-testid={`row-${node.value}`}>
        <Tree.Indicator data-testid={`ind-${node.value}`}>
          {node.children === undefined ? "" : "▸"}
        </Tree.Indicator>
        {node.value}
      </Tree.Row>
      {node.children !== undefined && (
        <Tree.Group
          data-testid={`group-${node.value}`}
          {...(transition !== undefined && { transition })}
          {...(keepMounted !== undefined && { keepMounted })}
        >
          <Nodes
            nodes={node.children}
            {...(transition !== undefined && { transition })}
            {...(keepMounted !== undefined && { keepMounted })}
          />
        </Tree.Group>
      )}
    </Tree.Item>
  ));
}

function Frame({ children }: { children: ReactNode }): ReactNode {
  return (
    <div style={{ padding: 20 }} data-testid="frame">
      <button type="button" data-testid="before">
        Before
      </button>
      <div style={{ margin: "10px 0" }}>{children}</div>
      <button type="button" data-testid="after">
        After
      </button>
    </div>
  );
}

function Folders({
  root,
  scroll = false,
  keepMounted,
}: {
  root?: TreeRootProps;
  scroll?: boolean;
  keepMounted?: boolean;
}): ReactNode {
  const style = scroll ? { maxBlockSize: "10rem", overflow: "auto", padding: 12 } : undefined;
  return (
    <Frame>
      <Tree.Root {...root}>
        <Tree.Label>Folders</Tree.Label>
        <Tree.List style={style}>
          <Nodes nodes={FOLDERS} {...(keepMounted !== undefined && { keepMounted })} />
        </Tree.List>
      </Tree.Root>
    </Frame>
  );
}

describe("Tree (browser)", () => {
  describe("the List's hand-over (collection.md 17.4)", () => {
    it("Tab: the entry item has focus and matches :focus-visible; a click hands on without the ring", async () => {
      render(<Folders />);
      await user.click(byId("before"));
      await user.tab();
      expect(active()).toBe(row("f1"));
      expect(row("f1").matches(":focus-visible")).toBe(true);
      expect(list().getAttribute("tabindex")).toBe("-1");
      await user.click(byId("before"));
      await user.click(row("f3"));
      expect(active()).toBe(row("f3"));
      if (supportsFocusVisibleOption) expect(row("f3").matches(":focus-visible")).toBe(false);
    });

    it("Shift+Tab from a Row leaves the Tree, also after an open re-rendered it", async () => {
      render(<Folders />);
      await user.click(byId("before"));
      await user.tab();
      await user.keyboard("{ArrowDown}{ArrowRight}");
      expect(row("f2").getAttribute("aria-expanded")).toBe("true");
      expect(list().getAttribute("tabindex")).toBe("-1");
      await user.tab({ shift: true });
      expect(active()).toBe(byId("before"));
      await user.tab();
      expect(active()).toBe(row("f2"));
      await user.tab();
      expect(active()).toBe(byId("after"));
    });
  });

  describe("scrolling (17.4 rule 5)", () => {
    it("a move scrolls the List by the smallest amount and leaves the page still", async () => {
      render(<Folders scroll root={{ defaultOpen: ["f1", "f2", "f3"] }} />);
      await user.click(byId("before"));
      await user.tab();
      const pageY = window.scrollY;
      expect(list().scrollTop).toBe(0);
      await user.keyboard("{ArrowDown}");
      expect(list().scrollTop).toBe(0);
      await user.keyboard("{End}");
      const box = list().getBoundingClientRect();
      const item = row("f8").getBoundingClientRect();
      expect(item.bottom).toBeLessThanOrEqual(box.bottom + 1);
      expect(item.top).toBeGreaterThanOrEqual(box.top - 1);
      expect(window.scrollY).toBe(pageY);
    });
  });

  describe("focus repair on a collapse (17.5 rule 4)", () => {
    for (const keepMounted of [false, true]) {
      it(`${keepMounted ? "keepMounted (a hidden Activity)" : "unmounted children"}: focus is on the branch's Row before the next frame; no focusout towards <body>`, async () => {
        render(<Folders keepMounted={keepMounted} root={{ defaultOpen: ["f2"] }} />);
        const outs: (EventTarget | null)[] = [];
        byId("frame").addEventListener("focusout", (e) => outs.push(e.relatedTarget));
        act(() => row("f2/3").focus());
        // From a script, while the child keeps focus (a press would move focus first).
        act(() => ind("f2").click());
        await nextFrame();
        expect(active()).toBe(row("f2"));
        expect(outs).not.toContain(null);
        expect(outs.at(-1)).toBe(row("f2"));
        expect(list().getAttribute("tabindex")).toBe("-1");
      });
    }
  });

  // collection.md 17.9 and the Root's chrome store: a Tree with no Label and no Empty keeps the
  // server HTML of a boundary in an open Group until it hydrates (the first commit changes their
  // presence; a context change would client-render the boundary with its fallback).
  describe("hydration of a boundary inside a Group (17.9)", () => {
    function Late({ gate }: { gate: Promise<void> }): ReactNode {
      return (
        <Tree.Root defaultOpen={["src"]}>
          <Tree.List aria-label="Files">
            <Tree.Item value="src" branch>
              <Tree.Row data-testid="row-src">src</Tree.Row>
              <Tree.Group>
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
        </Tree.Root>
      );
    }

    it("no Label, no Empty: the server row stays, never the fallback, until the boundary hydrates", async () => {
      const g = hydrationGate();
      const { container } = await hydrateFromServer(<Late gate={fulfilledPromise()} />, {
        client: <Late gate={g.promise} />,
        inAct: true,
      });
      let fallback = false;
      const mo = new MutationObserver(() => {
        if (container.textContent?.includes("Loading")) fallback = true;
      });
      mo.observe(container, { childList: true, subtree: true, characterData: true });
      await nextFrame();
      await nextFrame();
      expect(row("src/a")).toBeInTheDocument();
      expect(list().getAttribute("aria-busy")).toBe("true");
      await act(async () => g.open());
      await expect.poll(() => list().hasAttribute("aria-busy")).toBe(false);
      mo.disconnect();
      expect(fallback).toBe(false);
      expect(row("src/a")).toBeInTheDocument();
    });
  });

  describe("link Rows (tree.md 7)", () => {
    afterEach(() => {
      history.replaceState(null, "", location.pathname + location.search);
    });

    it("Enter follows the link; Space clicks it; the Indicator opens without following", async () => {
      render(
        <Tree.Root>
          <Tree.List aria-label="Docs">
            <Tree.Item value="guide" branch>
              <Tree.Row data-testid="row-guide" render={<a href="#guide" />}>
                <Tree.Indicator data-testid="ind-guide">▸</Tree.Indicator>
                Guide
              </Tree.Row>
              <Tree.Group>
                <Tree.Item value="intro">
                  <Tree.Row data-testid="row-intro" render={<a href="#intro" />}>
                    Intro
                  </Tree.Row>
                </Tree.Item>
              </Tree.Group>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>,
      );
      await user.click(ind("guide"));
      expect(row("guide").getAttribute("aria-expanded")).toBe("true");
      expect(location.hash).toBe("");
      act(() => row("intro").focus());
      await user.keyboard("{Enter}");
      await expect.poll(() => location.hash).toBe("#intro");
      act(() => row("guide").focus());
      await user.keyboard(" ");
      await expect.poll(() => location.hash).toBe("#guide");
      expect(row("guide").getAttribute("aria-expanded")).toBe("true");
      // Space is the library's: no page scroll.
      expect(active()).toBe(row("guide"));
    });
  });

  describe.runIf(browserName === "chromium")("accessibility tree (Chromium)", () => {
    it("treeitems with level, expanded and selected; the tree named by the Label", async () => {
      render(
        <Folders
          root={{ selectionMode: "multiple", defaultOpen: ["f1"], defaultValue: ["f1/2"] }}
        />,
      );
      const tree = await axNodeOf(list());
      expect(tree.role?.value).toBe("tree");
      expect(tree.name?.value).toBe("Folders");
      expect(axProperty(tree, "multiselectable")).toBe(true);
      const f1 = await axNodeOf(row("f1"));
      expect(f1.role?.value).toBe("treeitem");
      expect(f1.name?.value).toBe("f1");
      expect(axProperty(f1, "level")).toBe(1);
      expect(axProperty(f1, "expanded")).toBe(true);
      const child = await axNodeOf(row("f1/2"));
      expect(axProperty(child, "level")).toBe(2);
      expect(axProperty(child, "selected")).toBe(true);
      expect(axProperty(await axNodeOf(row("f2")), "expanded")).toBe(false);
    });
  });

  describe("axe", () => {
    it("no violation: a selectable tree with open branches, a disabled item and a busy Group", async () => {
      render(
        <div data-testid="box">
          <Tree.Root selectionMode="single" defaultOpen={["a", "b"]} defaultValue="a/1">
            <Tree.Label>Files</Tree.Label>
            <Tree.List>
              <Tree.Item value="a" branch>
                <Tree.Row>
                  <Tree.Indicator>▸</Tree.Indicator>a
                </Tree.Row>
                <Tree.Group>
                  <Tree.Item value="a/1">
                    <Tree.Row>a1</Tree.Row>
                  </Tree.Item>
                  <Tree.Item value="a/2" disabled>
                    <Tree.Row>a2</Tree.Row>
                  </Tree.Item>
                </Tree.Group>
              </Tree.Item>
              <Tree.Item value="b" branch>
                <Tree.Row>b</Tree.Row>
                <Tree.Group>
                  <Tree.Status>Loading…</Tree.Status>
                </Tree.Group>
              </Tree.Item>
            </Tree.List>
          </Tree.Root>
        </div>,
      );
      expect(await axeViolations(byId("box"))).toEqual([]);
    });

    it("no violation: an empty Tree with Empty, and a navigation tree of links", async () => {
      render(
        <div data-testid="box">
          <Tree.Root>
            <Tree.Label>Nothing</Tree.Label>
            <Tree.List />
            <Tree.Empty>No files</Tree.Empty>
          </Tree.Root>
          <Tree.Root defaultOpen={["guide"]}>
            <Tree.List aria-label="Docs">
              <Tree.Item value="guide" branch>
                <Tree.Row render={<a href="#guide" />}>
                  <Tree.Indicator>▸</Tree.Indicator>
                  Guide
                </Tree.Row>
                <Tree.Group>
                  <Tree.Item value="intro">
                    <Tree.Row render={<a href="#intro" aria-current="page" />}>Intro</Tree.Row>
                  </Tree.Item>
                </Tree.Group>
              </Tree.Item>
            </Tree.List>
          </Tree.Root>
        </div>,
      );
      expect(await axeViolations(byId("box"))).toEqual([]);
    });
  });

  // tree.md 9: a Group's `transition` animates the branch's own opens and closes, in the commit
  // that shows or hides the Group: the action's transition, or the deferred render that follows
  // the urgent path (uncontrolled, no action). The Row's optimistic `data-open` is a sync-lane
  // commit and starts none.
  describe("the Group's `transition` (tree.md 9, conventions 5.2)", () => {
    const FADE = `
      ::view-transition-old(.branch) { animation: 60ms both fsui-tree-out; }
      ::view-transition-new(.branch) { animation: 60ms both fsui-tree-in; }
      @keyframes fsui-tree-out { to { opacity: 0; } }
      @keyframes fsui-tree-in { from { opacity: 0; } }
    `;

    function Animated({ action }: { action?: () => unknown }): ReactNode {
      return (
        <Tree.Root {...(action !== undefined && { openChangeAction: action })}>
          <Tree.List aria-label="Folders">
            <Nodes nodes={FOLDERS.slice(0, 3)} transition="branch" />
          </Tree.List>
        </Tree.Root>
      );
    }

    /** Records the `view-transition-name` React gives the Group of `value`. */
    function recordName(value: string): { readonly names: Set<string>; stop(): void } {
      const names = new Set<string>();
      const read = (el: Element) => {
        if (
          el instanceof HTMLElement &&
          el.dataset.testid === `group-${value}` &&
          el.style.viewTransitionName !== ""
        ) {
          names.add(el.style.viewTransitionName);
        }
      };
      const mo = new MutationObserver((records) => {
        for (const record of records) {
          read(record.target as Element);
          record.addedNodes.forEach((n) => n instanceof Element && read(n));
        }
      });
      mo.observe(list(), {
        attributes: true,
        attributeFilter: ["style"],
        childList: true,
        subtree: true,
      });
      return { names, stop: () => mo.disconnect() };
    }

    /** Opens or closes `f2` with a script click; whether its Group's image was generated. */
    async function toggleAndRead(open: boolean): Promise<{ calls: number; image: boolean }> {
      const recorded = recordName("f2");
      let oldName = "";
      const vt = spyViewTransitions(() => {
        oldName = group("f2")?.style.viewTransitionName ?? "";
      });
      ind("f2").click();
      await expect.poll(() => group("f2") !== null).toBe(open);
      await expect.poll(() => vt.calls()).toBe(1);
      await vt.transitions[0]!.ready.catch(() => {});
      recorded.stop();
      const name = open ? [...recorded.names][0] : oldName;
      const image =
        name !== undefined &&
        name !== "" &&
        imageGenerated(`::view-transition-${open ? "new" : "old"}(${name})`);
      await vt.transitions[0]!.finished.catch(() => {});
      vt.restore();
      await viewTransitionFinished();
      return { calls: vt.calls(), image };
    }

    for (const withAction of [true, false]) {
      it(`${withAction ? "with an action" : "the urgent path (no action)"}: the Group plays enter on open and exit on close`, async () => {
        const removeStyle = addStyle(FADE);
        try {
          render(<Animated {...(withAction && { action: async () => {} })} />);
          await viewTransitionFinished();
          leaveActEnvironment();
          const opened = await toggleAndRead(true);
          expect(opened).toEqual({ calls: 1, image: true });
          const closed = await toggleAndRead(false);
          expect(closed).toEqual({ calls: 1, image: true });
        } finally {
          removeStyle();
        }
      });
    }

    it("the optimistic Row of a pending open starts no view transition", async () => {
      const d = deferred();
      render(<Animated action={() => d.promise} />);
      await viewTransitionFinished();
      leaveActEnvironment();
      const vt = spyViewTransitions();
      ind("f2").click();
      await expect.poll(() => row("f2").hasAttribute("data-open")).toBe(true);
      await nextFrame();
      await nextFrame();
      expect(vt.calls()).toBe(0);
      d.resolve();
      await expect.poll(() => group("f2") !== null).toBe(true);
      await viewTransitionFinished();
      vt.restore();
    });

    it("without `transition` a toggle starts no view transition", async () => {
      render(<Folders />);
      leaveActEnvironment();
      const vt = spyViewTransitions();
      ind("f2").click();
      await expect.poll(() => group("f2") !== null).toBe(true);
      await nextFrame();
      await nextFrame();
      vt.restore();
      expect(vt.calls()).toBe(0);
    });
  });

  describe("about 3,000 items (collection.md 17.8)", () => {
    it("an arrow key renders no Row; a pick renders the picked one; an open renders the branch and its children", async () => {
      // 30 branches of 99 leaves, all open but the last: 2,901 items mounted.
      const big: Node[] = Array.from({ length: 30 }, (_, i) => ({
        value: `b${i}`,
        children: Array.from({ length: 99 }, (_, j) => ({ value: `b${i}/${j}` })),
      }));
      const rendered: string[] = [];
      function Big(): ReactNode {
        return (
          <Tree.Root selectionMode="multiple" defaultOpen={big.slice(0, 29).map((b) => b.value)}>
            <Tree.List aria-label="Many" style={{ maxBlockSize: "20rem", overflow: "auto" }}>
              {big.map((b) => (
                <Tree.Item key={b.value} value={b.value} branch>
                  <Tree.Row data-testid={`row-${b.value}`}>
                    {() => {
                      rendered.push(b.value);
                      return (
                        <>
                          <Tree.Indicator data-testid={`ind-${b.value}`}>▸</Tree.Indicator>
                          {b.value}
                        </>
                      );
                    }}
                  </Tree.Row>
                  <Tree.Group>
                    {b.children!.map((c) => (
                      <Tree.Item key={c.value} value={c.value}>
                        <Tree.Row data-testid={`row-${c.value}`}>
                          {() => {
                            rendered.push(c.value);
                            return c.value;
                          }}
                        </Tree.Row>
                      </Tree.Item>
                    ))}
                  </Tree.Group>
                </Tree.Item>
              ))}
            </Tree.List>
          </Tree.Root>
        );
      }
      render(<Big />);
      expect(document.querySelectorAll('[role="treeitem"]').length).toBe(29 * 99 + 30);
      const key = (k: string) =>
        new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true });
      act(() => row("b0/0").focus());
      act(() => {
        row("b0/0").dispatchEvent(key("ArrowDown"));
      });
      rendered.length = 0;
      const arrowStart = performance.now();
      act(() => {
        row("b0/1").dispatchEvent(key("ArrowDown"));
      });
      const arrow = performance.now() - arrowStart;
      expect(active()).toBe(row("b0/2"));
      expect(rendered).toEqual([]);

      const pickStart = performance.now();
      act(() => {
        row("b0/2").click();
      });
      const pick = performance.now() - pickStart;
      expect(row("b0/2").getAttribute("aria-selected")).toBe("true");
      expect(new Set(rendered)).toEqual(new Set(["b0/2"]));

      rendered.length = 0;
      const openStart = performance.now();
      await act(async () => {
        ind("b29").click();
      });
      const open = performance.now() - openStart;
      expect(row("b29").getAttribute("aria-expanded")).toBe("true");
      // The branch's Row twice (its optimistic `data-open`, then the shown `aria-expanded`), each
      // new child once, no other Row.
      expect(rendered.filter((v) => v === "b29").length).toBeLessThanOrEqual(2);
      expect(rendered.filter((v) => v !== "b29").length).toBe(99);
      expect(rendered.every((v) => v.startsWith("b29"))).toBe(true);

      rendered.length = 0;
      const closeStart = performance.now();
      await act(async () => {
        ind("b29").click();
      });
      const close = performance.now() - closeStart;
      expect(row("b29").getAttribute("aria-expanded")).toBe("false");
      expect(new Set(rendered)).toEqual(new Set(["b29"]));
      // Development React; recorded, the arrow bounded (memo/developer/issue-319-tree.md).
      console.info(
        `Tree 2,901 (${browserName}): arrow ${arrow.toFixed(1)} ms, pick ${pick.toFixed(1)} ms, ` +
          `open ${open.toFixed(1)} ms, close ${close.toFixed(1)} ms`,
      );
      expect(arrow).toBeLessThan(50);
    });
  });
});

/** The unrelated-update rows' harness (testing.md 10.1, #242): a Group with `transition`. */
function UnrelatedHarness({ transition, inside, shown }: UnrelatedUpdateHarnessProps) {
  const rootProps =
    shown === undefined
      ? { defaultOpen: [] }
      : { open: shown ? ["a"] : [], openChangeAction: () => {} };
  return (
    <Tree.Root {...rootProps}>
      <Tree.List aria-label="Unrelated">
        <Tree.Item value="a" branch>
          <Tree.Row>
            <Tree.Indicator data-testid="vt-ind-a">▸</Tree.Indicator>a
          </Tree.Row>
          <Tree.Group transition={transition} data-testid="vt-group-a">
            <Tree.Item value="a/1">
              <Tree.Row>a1 {inside}</Tree.Row>
            </Tree.Item>
          </Tree.Group>
        </Tree.Item>
        <Tree.Item value="b">
          <Tree.Row>b</Tree.Row>
        </Tree.Item>
      </Tree.List>
    </Tree.Root>
  );
}

const vtShown = () => screen.queryByTestId("vt-group-a") !== null;
async function openVt(): Promise<void> {
  screen.getByTestId("vt-ind-a").click();
  await expect.poll(vtShown).toBe(true);
}

unrelatedUpdateRows("Tree.Group", {
  Harness: UnrelatedHarness,
  rests: [{ name: "closed" }, { name: "open", reach: openVt }],
  show: openVt,
  dispatch: { name: "an Indicator's open", run: openVt },
  isShown: vtShown,
  kind: "fsui-tree-open",
  secondWraps: true,
  contrast: "inside",
  // A Group mounts on open and unmounts on close: `enter` / `exit` play for any cause.
  mountsOnShow: true,
  // An outer Tree whose open Group holds the first one: the inner open changes the outer Group's
  // size, and the outer Group is an ancestor of the change (conventions 5.1, reach).
  Second: ({ transition, children }) => (
    <Tree.Root defaultOpen={["o"]}>
      <Tree.List aria-label="Outer">
        <Tree.Item value="o" branch>
          <Tree.Row>Other</Tree.Row>
          <Tree.Group transition={transition} data-testid="vt-second">
            {children}
          </Tree.Group>
        </Tree.Item>
      </Tree.List>
    </Tree.Root>
  ),
});
