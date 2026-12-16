// Grid in the three engines (design/components/grid.md 13, the browser rows of the Grid test plan
// in design/CHANGELOG.md "2026-12-16, #319: Grid (design)"): the focus guard (Tab out, Shift+Tab
// out, Tab in, Shift+Tab in), a press on a link in a cell and a text-selection drag do not pick,
// a keyed reorder on sort keeps focus on the cell, a per-row `<ViewTransition>` animates a sort
// (with the `fsui-grid-sort*` types) and captures a rejected pick's rollback, scrolling under a
// sticky header with `scroll-padding-top`, selective hydration of a late Body boundary through a
// pick and a sort, a SelectRow pressed before hydration, the accessibility tree (Chromium), axe,
// and the script-time budget at 3,000 rows of 10 cells.
import { act, render, screen } from "@testing-library/react";
import { Suspense, ViewTransition, startTransition, useState } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { axNodeOf, axProperty } from "../__tests__/ax-tree.js";
import { axeViolations } from "../__tests__/axe.js";
import { centre, mouse } from "../__tests__/browser-commands.js";
import {
  addStyle,
  imageGenerated,
  leaveActEnvironment,
  spyViewTransitions,
  viewTransitionFinished,
} from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { browserName } from "../__tests__/engine.js";
import {
  Gate,
  deferred,
  fulfilledPromise,
  hydrateFromServer,
  hydrationGate,
} from "../__tests__/helpers.js";
import { Grid } from "./index.js";
import type { GridRootProps, GridSort } from "./index.js";

const byId = (id: string) => screen.getByTestId(id);
const row = (id: string) => byId(`row-${id}`);
const cell = (id: string, column: number) => byId(`c-${id}-${column}`);
const table = () => byId("table");
const active = () => document.activeElement;
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

afterEach(async () => {
  await mouse.releaseHeld();
});

interface Member {
  readonly id: string;
  readonly name: string;
  readonly joined: number;
}

const MEMBERS: readonly Member[] = Array.from({ length: 12 }, (_, i) => ({
  id: `m${i}`,
  name: `Name ${String.fromCharCode(97 + ((i * 5 + 3) % 12))}`,
  joined: 2000 + i,
}));

function sortMembers(list: readonly Member[], sort: GridSort | null): readonly Member[] {
  if (sort === null) return list;
  const sorted = [...list].sort((a, b) =>
    sort.column === "name" ? a.name.localeCompare(b.name) : a.joined - b.joined,
  );
  return sort.direction === "descending" ? sorted.reverse() : sorted;
}

function MemberRows({
  members,
  transition = false,
}: {
  members: readonly Member[];
  transition?: boolean;
}): ReactNode {
  return members.map((m) => {
    const element = (
      <Grid.Row key={m.id} value={m.id} data-testid={`row-${m.id}`}>
        <Grid.Cell data-testid={`c-${m.id}-0`}>
          <Grid.SelectRow aria-label={`Select ${m.name}`} data-testid={`sel-${m.id}`} />
        </Grid.Cell>
        <Grid.RowHeader data-testid={`c-${m.id}-1`}>
          <a href={`#${m.id}`} data-testid={`link-${m.id}`}>
            {m.name}
          </a>
        </Grid.RowHeader>
        <Grid.Cell data-testid={`c-${m.id}-2`}>{m.joined}</Grid.Cell>
      </Grid.Row>
    );
    return transition ? (
      <ViewTransition key={m.id} name={`grid-row-${m.id}`}>
        {element}
      </ViewTransition>
    ) : (
      element
    );
  });
}

type MembersProps = Omit<GridRootProps, "children"> & {
  readonly members?: readonly Member[];
  readonly transition?: boolean;
  readonly scroll?: boolean;
};

function Members({
  members = MEMBERS,
  transition = false,
  scroll = false,
  ...root
}: MembersProps): ReactNode {
  const [sort, setSort] = useState<GridSort | null>(null);
  const grid = (
    <Grid.Root
      selectionMode="multiple"
      {...(root as GridRootProps)}
      sort={sort}
      sortChangeAction={async (next) => {
        await (root.sortChangeAction as ((n: GridSort | null) => unknown) | undefined)?.(next);
        startTransition(() => setSort(next));
      }}
    >
      <Grid.Table aria-label="Members" data-testid="table" className="grid">
        <Grid.Head>
          <Grid.Row>
            <Grid.ColumnHeader data-testid="h-0">
              <Grid.SelectAll aria-label="Select all members" />
            </Grid.ColumnHeader>
            <Grid.ColumnHeader column="name" data-testid="h-1">
              <Grid.SortTrigger data-testid="sort-name">Name</Grid.SortTrigger>
            </Grid.ColumnHeader>
            <Grid.ColumnHeader column="joined" data-testid="h-2">
              <Grid.SortTrigger data-testid="sort-joined">Joined</Grid.SortTrigger>
            </Grid.ColumnHeader>
          </Grid.Row>
        </Grid.Head>
        <Grid.Body>
          <MemberRows members={sortMembers(members, sort)} transition={transition} />
        </Grid.Body>
      </Grid.Table>
    </Grid.Root>
  );
  return (
    <div style={{ padding: 20 }}>
      <button type="button" data-testid="before">
        Before
      </button>
      {scroll ? (
        <div data-testid="scroller" className="scroller" tabIndex={-1}>
          {grid}
        </div>
      ) : (
        grid
      )}
      <button type="button" data-testid="after">
        After
      </button>
    </div>
  );
}

describe("Grid (browser)", () => {
  describe("one Tab stop: the focus guard (grid.md 6)", () => {
    it("Tab in lands on the entry cell with the ring; Tab out from a cell skips every cell's content", async () => {
      render(<Members />);
      await user.click(byId("before"));
      await user.tab();
      expect(active()).toBe(cell("m0", 0));
      expect(cell("m0", 0).matches(":focus-visible")).toBe(true);
      await user.keyboard("{ArrowRight}{ArrowDown}");
      expect(active()).toBe(cell("m1", 1));
      await user.tab();
      expect(active()).toBe(byId("after"));
    });

    it("Shift+Tab in through the guard lands on the last-focused cell; Shift+Tab out from a cell", async () => {
      render(<Members />);
      await user.click(byId("before"));
      await user.tab();
      await user.keyboard("{ArrowDown}{ArrowDown}{ArrowRight}");
      expect(active()).toBe(cell("m2", 1));
      await user.tab();
      expect(active()).toBe(byId("after"));
      await user.tab({ shift: true });
      expect(active()).toBe(cell("m2", 1));
      await user.tab({ shift: true });
      expect(active()).toBe(byId("before"));
      await user.tab();
      expect(active()).toBe(cell("m2", 1));
    });

    it("after a click on the button after the grid, Shift+Tab comes back to the grid", async () => {
      render(<Members />);
      await user.click(cell("m3", 2));
      await user.click(byId("after"));
      await user.tab({ shift: true });
      expect(active()).toBe(cell("m3", 2));
    });

    it("Tab from content inside a cell walks natively; F2 / Escape go in and out", async () => {
      render(<Members />);
      await user.click(byId("before"));
      await user.tab();
      await user.keyboard("{ArrowRight}{F2}");
      expect(active()).toBe(byId("link-m0"));
      await user.keyboard("{Escape}");
      expect(active()).toBe(cell("m0", 1));
    });
  });

  describe("clicks that do not pick (grid.md 4)", () => {
    it("a press on a link in a cell does not pick; a press on plain cell text does", async () => {
      render(<Members />);
      const link = byId("link-m2");
      link.addEventListener("click", (e) => e.preventDefault());
      await user.click(link);
      expect(row("m2").getAttribute("aria-selected")).toBe("false");
      await user.click(cell("m2", 2));
      expect(row("m2").getAttribute("aria-selected")).toBe("true");
    });

    it("dragging to select text in a cell does not pick", async () => {
      render(<Members />);
      // Real pointer input lands outside any act scope.
      leaveActEnvironment();
      const target = cell("m4", 2);
      const box = target.getBoundingClientRect();
      await mouse.down(box.left + 2, box.top + box.height / 2);
      await mouse.move(box.left + box.width / 2, box.top + box.height / 2);
      await mouse.up(box.right - 2, box.top + box.height / 2);
      await nextFrame();
      expect(document.getSelection()?.isCollapsed).toBe(false);
      expect(row("m4").getAttribute("aria-selected")).toBe("false");
      const c = centre(cell("m5", 2));
      await mouse.click(c.x, c.y);
      await expect.poll(() => row("m5").getAttribute("aria-selected")).toBe("true");
    });
  });

  describe("sort and focus (grid.md 3, 9)", () => {
    it("a keyed reorder on sort keeps focus on the cell", async () => {
      render(<Members />);
      await user.click(cell("m7", 2));
      await user.keyboard("{Home}{ArrowUp}");
      // Back to the cell of m7, then sort by name from the keyboard through the header.
      await user.click(cell("m7", 2));
      expect(active()).toBe(cell("m7", 2));
      byId("sort-name").click();
      await expect.poll(() => byId("h-1").getAttribute("aria-sort")).toBe("ascending");
      expect(active()).toBe(cell("m7", 2));
      expect(table().querySelector("tbody tr")).not.toBe(row("m0"));
    });
  });

  describe("view transitions with consumer keyed boundaries per row (grid.md 9)", () => {
    it("a sort reorders the rows inside one view transition with the fsui-grid-sort types", async () => {
      const removeStyle = addStyle(
        "::view-transition-group(*) { animation-duration: 60ms; } .grid { border-collapse: collapse; }",
      );
      try {
        render(<Members transition />);
        await viewTransitionFinished();
        leaveActEnvironment();
        const types: string[][] = [];
        const vt = spyViewTransitions((arg) => {
          const t = (arg as { types?: Iterable<string> } | undefined)?.types;
          types.push(t === undefined ? [] : [...t]);
        });
        // m9 ("Name a") moves from the last rows to the first.
        byId("sort-name").click();
        await expect.poll(() => vt.calls()).toBeGreaterThan(0);
        await vt.transitions[0]!.ready.catch(() => {});
        const first = table().querySelector("tbody tr")?.getAttribute("data-testid");
        const group = imageGenerated("::view-transition-group(grid-row-m9)");
        const image = imageGenerated("::view-transition-new(grid-row-m9)");
        await vt.transitions[0]!.finished.catch(() => {});
        vt.restore();
        await viewTransitionFinished();
        expect(byId("h-1").getAttribute("aria-sort")).toBe("ascending");
        expect(first).toBe("row-m9");
        expect(types[0]).toEqual(
          expect.arrayContaining(["fsui-grid", "fsui-grid-sort", "fsui-grid-sort-ascending"]),
        );
        console.info(`Grid VT (${browserName}): row group ${group}, new image ${image}`);
        expect(group).toBe(true);
        expect(image).toBe(true);
      } finally {
        removeStyle();
      }
    });

    it("a rejected pick rolls back inside the captured state of the view transition", async () => {
      const d = deferred();
      render(
        <Members
          transition
          valueChangeAction={async (_next: string[], details: { reject: () => void }) => {
            await d.promise;
            details.reject();
          }}
        />,
      );
      await viewTransitionFinished();
      leaveActEnvironment();
      cell("m1", 2).click();
      await expect.poll(() => row("m1").getAttribute("aria-selected")).toBe("true");
      await viewTransitionFinished();
      const captured: string[] = [];
      const original = document.startViewTransition.bind(document);
      document.startViewTransition = ((arg: { update?: () => unknown }) =>
        original({
          ...arg,
          update: async () => {
            await arg.update?.();
            captured.push(
              `${row("m1").getAttribute("aria-selected")}${row("m1").hasAttribute("data-pending") ? "+pending" : ""}`,
            );
          },
        } as StartViewTransitionOptions)) as typeof document.startViewTransition;
      try {
        d.resolve();
        await expect.poll(() => row("m1").getAttribute("aria-selected")).toBe("false");
        await viewTransitionFinished();
        expect(captured.at(-1)).toBe("false");
      } finally {
        document.startViewTransition = original;
      }
    });
  });

  describe("scrolling under a sticky header (grid.md 6, 9)", () => {
    it("with scroll-padding-top on the scroller, a focused cell is not hidden under the header", async () => {
      addStyle(`
        .scroller { max-block-size: 10rem; overflow: auto; scroll-padding-top: 3rem; }
        .scroller thead th { position: sticky; top: 0; background: white; block-size: 2.5rem; }
        .scroller td, .scroller tbody th { block-size: 2rem; }
      `);
      render(<Members scroll />);
      const scroller = byId("scroller");
      await user.click(byId("before"));
      await user.tab();
      await user.keyboard("{Control>}{End}{/Control}");
      expect(active()).toBe(cell("m11", 2));
      expect(scroller.scrollTop).toBeGreaterThan(0);
      await user.keyboard("{PageUp}");
      expect(active()).toBe(cell("m1", 2));
      const header = byId("h-2").getBoundingClientRect();
      const focused = cell("m1", 2).getBoundingClientRect();
      expect(focused.top).toBeGreaterThanOrEqual(header.bottom - 1);
    });
  });

  describe("hydration (grid.md 8, 13; collection.md 17.9, 17.11)", () => {
    function Late({ gate, ...root }: { gate: Promise<void> } & MembersRoot): ReactNode {
      return (
        <Grid.Root {...(root as GridRootProps)}>
          <Grid.Table aria-label="Members" data-testid="table">
            <Grid.Head>
              <Grid.Row>
                <Grid.ColumnHeader column="name" data-testid="h-1">
                  <Grid.SortTrigger data-testid="sort-name">Name</Grid.SortTrigger>
                </Grid.ColumnHeader>
              </Grid.Row>
            </Grid.Head>
            <Grid.Body>
              <Grid.Row value="ann" data-testid="row-ann">
                <Grid.Cell data-testid="c-ann">Ann</Grid.Cell>
              </Grid.Row>
            </Grid.Body>
            <Grid.Body>
              <Suspense fallback={<Grid.Status colSpan={1}>Loading</Grid.Status>}>
                <Gate promise={gate}>
                  <Grid.Row value="bob" data-testid="row-bob">
                    <Grid.Cell>Bob</Grid.Cell>
                  </Grid.Row>
                </Gate>
              </Suspense>
            </Grid.Body>
          </Grid.Table>
        </Grid.Root>
      );
    }
    type MembersRoot = Omit<GridRootProps, "children">;

    it("a late Body boundary keeps its server rows through a pick and a sort", async () => {
      const g = hydrationGate();
      const root: MembersRoot = {
        selectionMode: "single",
        sortChangeAction: async () => {},
      };
      const { container } = await hydrateFromServer(<Late gate={fulfilledPromise()} {...root} />, {
        client: <Late gate={g.promise} {...root} />,
        inAct: true,
      });
      let fallback = false;
      const mo = new MutationObserver(() => {
        if (container.textContent?.includes("Loading")) fallback = true;
      });
      mo.observe(container, { childList: true, subtree: true, characterData: true });
      await nextFrame();
      expect(table().getAttribute("aria-busy")).toBe("true");
      leaveActEnvironment();
      byId("c-ann").click();
      await expect.poll(() => row("ann").getAttribute("aria-selected")).toBe("true");
      byId("sort-name").click();
      await expect.poll(() => byId("sort-name").getAttribute("data-sort")).toBe("ascending");
      await nextFrame();
      await nextFrame();
      expect(fallback).toBe(false);
      expect(row("bob")).toBeInTheDocument();
      g.open();
      await expect.poll(() => table().hasAttribute("aria-busy")).toBe(false);
      await expect.poll(() => byId("h-1").getAttribute("aria-sort")).toBe("ascending");
      mo.disconnect();
      expect(fallback).toBe(false);
      expect(row("bob").getAttribute("aria-selected")).toBe("false");
    });

    it("a SelectRow pressed before hydration is put back to the selection when the Grid hydrates", async () => {
      const ui = (
        <Grid.Root selectionMode="multiple" defaultValue={["b"]}>
          <Grid.Table aria-label="x" data-testid="table">
            <Grid.Body>
              {["a", "b"].map((v) => (
                <Grid.Row key={v} value={v} data-testid={`row-${v}`}>
                  <Grid.Cell>
                    <Grid.SelectRow aria-label={`Select ${v}`} data-testid={`sel-${v}`} />
                  </Grid.Cell>
                </Grid.Row>
              ))}
            </Grid.Body>
          </Grid.Table>
        </Grid.Root>
      );
      await hydrateFromServer(ui, {
        inAct: true,
        mutate: (container) => {
          (container.querySelector('[data-testid="sel-a"]') as HTMLInputElement).click();
          (container.querySelector('[data-testid="sel-b"]') as HTMLInputElement).click();
        },
      });
      expect((byId("sel-a") as HTMLInputElement).checked).toBe(false);
      expect((byId("sel-b") as HTMLInputElement).checked).toBe(true);
      expect(row("a").getAttribute("aria-selected")).toBe("false");
    });
  });

  describe.runIf(browserName === "chromium")("accessibility tree (Chromium)", () => {
    it("grid, rows with aria-selected, gridcells, column headers with aria-sort", async () => {
      render(<Members defaultValue={["m1"]} />);
      byId("sort-name").click();
      await expect.poll(() => byId("h-1").getAttribute("aria-sort")).toBe("ascending");
      const grid = await axNodeOf(table());
      expect(grid.role?.value).toBe("grid");
      expect(grid.name?.value).toBe("Members");
      expect(axProperty(grid, "multiselectable")).toBe(true);
      expect(axProperty(await axNodeOf(row("m1")), "selected")).toBe(true);
      expect((await axNodeOf(cell("m1", 2))).role?.value).toBe("gridcell");
      expect((await axNodeOf(cell("m1", 1))).role?.value).toBe("rowheader");
      expect((await axNodeOf(byId("h-1"))).role?.value).toBe("columnheader");
    });

    it("static: a table, cells, no gridcell", async () => {
      render(
        <Grid.Root>
          <Grid.Table aria-label="Static" data-testid="table">
            <Grid.Head>
              <Grid.Row>
                <Grid.ColumnHeader>Letter</Grid.ColumnHeader>
              </Grid.Row>
            </Grid.Head>
            <Grid.Body>
              <Grid.Row value="b">
                <Grid.Cell>b</Grid.Cell>
              </Grid.Row>
              <Grid.Row value="a">
                <Grid.Cell data-testid="cell">a</Grid.Cell>
              </Grid.Row>
            </Grid.Body>
          </Grid.Table>
        </Grid.Root>,
      );
      expect((await axNodeOf(table())).role?.value).toBe("table");
      expect((await axNodeOf(byId("cell"))).role?.value).toBe("cell");
    });
  });

  describe("axe", () => {
    it("no violation: an interactive selectable grid with a sorted column and a disabled row", async () => {
      render(
        <div data-testid="box">
          <Grid.Root
            selectionMode="multiple"
            defaultValue={["b"]}
            defaultSort={{ column: "n", direction: "ascending" }}
          >
            <Grid.Table aria-label="People">
              <Grid.Head>
                <Grid.Row>
                  <Grid.ColumnHeader>
                    <Grid.SelectAll aria-label="Select all people" />
                  </Grid.ColumnHeader>
                  <Grid.ColumnHeader column="n">
                    <Grid.SortTrigger>Name</Grid.SortTrigger>
                  </Grid.ColumnHeader>
                </Grid.Row>
              </Grid.Head>
              <Grid.Body>
                {["a", "b", "c"].map((v) => (
                  <Grid.Row key={v} value={v} disabled={v === "c"}>
                    <Grid.Cell>
                      <Grid.SelectRow aria-label={`Select ${v}`} />
                    </Grid.Cell>
                    <Grid.RowHeader>{v}</Grid.RowHeader>
                  </Grid.Row>
                ))}
              </Grid.Body>
            </Grid.Table>
          </Grid.Root>
        </div>,
      );
      expect(await axeViolations(byId("box"))).toEqual([]);
    });

    it("no violation: a static table with a caption, a busy Body and an Empty", async () => {
      render(
        <div data-testid="box">
          <Grid.Root>
            <Grid.Table>
              <Grid.Caption>Orders</Grid.Caption>
              <Grid.Head>
                <Grid.Row>
                  <Grid.ColumnHeader column="id">
                    <Grid.SortTrigger>Id</Grid.SortTrigger>
                  </Grid.ColumnHeader>
                </Grid.Row>
              </Grid.Head>
              <Grid.Body>
                <Grid.Status colSpan={1}>Loading…</Grid.Status>
              </Grid.Body>
            </Grid.Table>
          </Grid.Root>
          <Grid.Root>
            <Grid.Table aria-label="Nothing">
              <Grid.Body />
            </Grid.Table>
            <Grid.Empty>No orders.</Grid.Empty>
          </Grid.Root>
        </div>,
      );
      expect(await axeViolations(byId("box"))).toEqual([]);
    });
  });

  describe("3,000 rows of 10 cells (collection.md 17.8; grid.md 13)", () => {
    it("an arrow key renders no Row; a pick renders the picked rows only; a sort settles", async () => {
      const COLUMNS = 10;
      const ROWS = Array.from({ length: 3000 }, (_, i) => `r${i}`);
      const rendered: string[] = [];
      function Big(): ReactNode {
        const [sort, setSort] = useState<GridSort | null>(null);
        const rows = sort?.direction === "descending" ? [...ROWS].reverse() : ROWS;
        return (
          <Grid.Root
            selectionMode="multiple"
            sort={sort}
            sortChangeAction={async (next) => setSort(next)}
          >
            <Grid.Table aria-label="Many" data-testid="table">
              <Grid.Head>
                <Grid.Row>
                  <Grid.ColumnHeader column="id">
                    <Grid.SortTrigger data-testid="sort-id">Id</Grid.SortTrigger>
                  </Grid.ColumnHeader>
                  {Array.from({ length: COLUMNS - 1 }, (_, c) => (
                    <Grid.ColumnHeader key={c}>{`C${c}`}</Grid.ColumnHeader>
                  ))}
                </Grid.Row>
              </Grid.Head>
              <Grid.Body>
                {rows.map((v) => (
                  <Grid.Row
                    key={v}
                    value={v}
                    data-testid={`row-${v}`}
                    className={() => {
                      rendered.push(v);
                      return undefined;
                    }}
                  >
                    {Array.from({ length: COLUMNS }, (_, c) => (
                      <Grid.Cell key={c} data-testid={c === 0 ? `c-${v}` : undefined}>
                        {c === 0 ? v : c}
                      </Grid.Cell>
                    ))}
                  </Grid.Row>
                ))}
              </Grid.Body>
            </Grid.Table>
          </Grid.Root>
        );
      }
      const mountStart = performance.now();
      render(<Big />);
      const mount = performance.now() - mountStart;
      expect(document.querySelectorAll("tbody tr").length).toBe(3000);
      const key = (k: string) =>
        new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true });
      act(() => byId("c-r0").focus());
      act(() => {
        byId("c-r0").dispatchEvent(key("ArrowDown"));
      });
      rendered.length = 0;
      const arrowStart = performance.now();
      act(() => {
        byId("c-r1").dispatchEvent(key("ArrowDown"));
      });
      const arrow = performance.now() - arrowStart;
      expect(active()).toBe(byId("c-r2"));
      expect(rendered).toEqual([]);

      const pickStart = performance.now();
      act(() => {
        byId("c-r2").click();
      });
      const pick = performance.now() - pickStart;
      expect(row("r2").getAttribute("aria-selected")).toBe("true");
      expect(new Set(rendered)).toEqual(new Set(["r2"]));

      rendered.length = 0;
      const sortStart = performance.now();
      await act(async () => {
        byId("sort-id").click();
      });
      await act(async () => {
        byId("sort-id").click();
      });
      const sort = performance.now() - sortStart;
      expect(table().querySelector("tbody tr")).toBe(row("r2999"));
      // Development React; recorded, the arrow bounded (memo/developer/issue-319-grid.md).
      console.info(
        `Grid 3,000x10 (${browserName}): mount ${mount.toFixed(0)} ms, arrow ${arrow.toFixed(1)} ms, ` +
          `pick ${pick.toFixed(1)} ms, two sorts ${sort.toFixed(1)} ms`,
      );
      expect(arrow).toBeLessThan(50);
    }, 90_000);
  });
});
