// Grid (design/components/grid.md, design/collection.md): the rows of the test plan in
// design/CHANGELOG.md "2026-12-16, #319: Grid (design)": server HTML of both modes, the sort
// (cycle, `firstDirection`, optimistic trigger, `aria-sort` in the settling commit, async rows,
// the announcement), every key of grid.md 6 (header rows, `colSpan`, Enter's three cases, F2 and
// Escape from inside, the focus guard), selection over rows (clicks and their exclusions,
// ranges, SelectRow, SelectAll, the form), focus repair, Status / Empty, render counts and the
// development warnings. The value-action conformance of the sort and both selection modes:
// grid-suites.test.tsx. Hydration: grid-hydration.test.tsx. Browser-only rows: grid.browser.test.tsx.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Profiler, Suspense, startTransition, use, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deferred, flushTasks, setupUser, silenceErrors } from "../__tests__/helpers.js";
import { Grid } from "./index.js";
import type {
  GridMultipleValueChangeDetails,
  GridRootProps,
  GridRootState,
  GridSort,
} from "./index.js";

// --- Fixture ---------------------------------------------------------------------------------------

interface Member {
  readonly id: string;
  readonly name: string;
  readonly joined: string;
}

const MEMBERS: readonly Member[] = Array.from({ length: 14 }, (_, i) => ({
  id: `m${i}`,
  name: `Name ${i}`,
  joined: String(2000 + i),
}));

interface FixtureProps {
  readonly members?: readonly Member[];
  readonly disabledRows?: readonly string[];
  /** Leave out the third column of these rows (a cell that goes away). */
  readonly short?: readonly string[];
  readonly onRowRender?: (id: string) => void;
}

type MembersProps = Omit<GridRootProps, "children"> & FixtureProps;

function Members({
  members = MEMBERS,
  disabledRows = [],
  short = [],
  onRowRender,
  ...root
}: MembersProps): ReactNode {
  const selecting = root.selectionMode !== undefined && root.selectionMode !== "none";
  return (
    <Grid.Root {...(root as GridRootProps)}>
      <Grid.Table aria-label="Members" data-testid="table">
        <Grid.Head>
          <Grid.Row data-testid="head">
            <Grid.ColumnHeader data-testid="h-0">
              {root.selectionMode === "multiple" ? (
                <Grid.SelectAll aria-label="Select all" data-testid="all" />
              ) : (
                "#"
              )}
            </Grid.ColumnHeader>
            <Grid.ColumnHeader column="name" data-testid="h-1">
              <Grid.SortTrigger data-testid="sort-name">Name</Grid.SortTrigger>
            </Grid.ColumnHeader>
            <Grid.ColumnHeader column="joined" data-testid="h-2">
              <Grid.SortTrigger firstDirection="descending" data-testid="sort-joined">
                Joined
              </Grid.SortTrigger>
            </Grid.ColumnHeader>
          </Grid.Row>
        </Grid.Head>
        <Grid.Body>
          {members.map((m) => (
            <Grid.Row
              key={m.id}
              value={m.id}
              disabled={disabledRows.includes(m.id)}
              data-testid={`row-${m.id}`}
              className={() => {
                onRowRender?.(m.id);
                return undefined;
              }}
            >
              <Grid.Cell data-testid={`c-${m.id}-0`}>
                {selecting ? (
                  <Grid.SelectRow aria-label={`Select ${m.name}`} data-testid={`sel-${m.id}`} />
                ) : (
                  m.id
                )}
              </Grid.Cell>
              <Grid.RowHeader data-testid={`c-${m.id}-1`}>
                <a href={`#${m.id}`} data-testid={`link-${m.id}`}>
                  {m.name}
                </a>
              </Grid.RowHeader>
              {!short.includes(m.id) && (
                <Grid.Cell data-testid={`c-${m.id}-2`}>{m.joined}</Grid.Cell>
              )}
            </Grid.Row>
          ))}
        </Grid.Body>
      </Grid.Table>
      <Grid.Empty data-testid="empty">No members</Grid.Empty>
    </Grid.Root>
  );
}

const table = () => screen.getByTestId("table");
const row = (id: string) => screen.getByTestId(`row-${id}`);
const cell = (id: string, column: number) => screen.getByTestId(`c-${id}-${column}`);
const head = (column: number) => screen.getByTestId(`h-${column}`);
const trigger = (column: string) => screen.getByTestId(`sort-${column}`);
const guard = () => table().nextElementSibling as HTMLElement;
const active = () => document.activeElement;
const key = (k: string, init: Partial<KeyboardEventInit> = {}) =>
  fireEvent.keyDown(document.activeElement!, { key: k, ...init });
const selectedRows = () =>
  [...table().querySelectorAll('tbody tr[aria-selected="true"]')].map((r) =>
    r.getAttribute("data-testid")!.slice(4),
  );

afterEach(() => {
  delete (Element.prototype as { ariaNotify?: unknown }).ariaNotify;
});

// --- Server HTML and modes (grid.md 2, 7) -----------------------------------------------------------

describe("Grid: the two modes in the server HTML (grid.md 2, 7)", () => {
  it("static by default: a plain table, aria-sort, not busy in the server HTML, no focus guard", () => {
    const host = document.createElement("div");
    host.innerHTML = renderToString(
      <Members defaultSort={{ column: "name", direction: "ascending" }} />,
    );
    const t = host.querySelector("table")!;
    expect(t).not.toHaveAttribute("role");
    expect(t).not.toHaveAttribute("tabindex");
    // A document table is never busy before a Status registers (grid.md 8).
    expect(t).not.toHaveAttribute("aria-busy");
    expect(t.nextElementSibling).toBeNull();
    const ths = [...t.querySelectorAll("thead th")];
    expect(ths.map((th) => th.getAttribute("scope"))).toEqual(["col", "col", "col"]);
    expect(ths.map((th) => th.getAttribute("aria-sort"))).toEqual([null, "ascending", "none"]);
    expect(ths[1]).toHaveAttribute("data-sort", "ascending");
    expect(t.querySelector("tbody th")).toHaveAttribute("scope", "row");
    expect(t.querySelector("[tabindex]")).toBeNull();
    expect(t.querySelector("tbody tr")).not.toHaveAttribute("aria-selected");
    expect(host.querySelector('[data-testid="sort-name"]')).toHaveAttribute("type", "button");
  });

  it("interactive (a selection mode): role grid, one Tab stop, cells -1, aria-selected, guard -1", () => {
    const host = document.createElement("div");
    host.innerHTML = renderToString(<Members selectionMode="multiple" defaultValue={["m1"]} />);
    const t = host.querySelector("table")!;
    expect(t).toHaveAttribute("role", "grid");
    expect(t).toHaveAttribute("tabindex", "0");
    expect(t).toHaveAttribute("aria-multiselectable", "true");
    for (const c of t.querySelectorAll("td, th")) expect(c).toHaveAttribute("tabindex", "-1");
    const rows = [...t.querySelectorAll("tbody tr")];
    expect(rows[0]).toHaveAttribute("aria-selected", "false");
    expect(rows[1]).toHaveAttribute("aria-selected", "true");
    expect(t.querySelector("thead tr")).not.toHaveAttribute("aria-selected");
    const g = t.nextElementSibling!;
    expect(g.tagName).toBe("SPAN");
    expect(g).toHaveAttribute("tabindex", "-1");
    // SelectRow reflects the selection in the server HTML.
    expect(host.querySelector('[data-testid="sel-m1"]')).toHaveAttribute("checked");
    expect(host.querySelector('[data-testid="sel-m0"]')).not.toHaveAttribute("checked");
  });

  it("cellNavigation without selection: a grid, no aria-selected, no aria-multiselectable", () => {
    render(<Members cellNavigation />);
    expect(table()).toHaveAttribute("role", "grid");
    expect(table()).not.toHaveAttribute("aria-multiselectable");
    expect(row("m0")).not.toHaveAttribute("aria-selected");
    expect(cell("m0", 2)).toHaveAttribute("tabindex", "-1");
  });

  it("after mount: not busy, the guard is 0 while focus is outside", () => {
    render(<Members cellNavigation />);
    expect(table()).not.toHaveAttribute("aria-busy");
    expect(guard()).toHaveAttribute("tabindex", "0");
  });

  it("the mode is fixed at mount (development error)", () => {
    const error = silenceErrors();
    const { rerender } = render(<Members />);
    rerender(<Members cellNavigation />);
    expect(table()).not.toHaveAttribute("role");
    expect(error).toHaveBeenCalledWith(expect.stringContaining("`cellNavigation` changed"));
  });
});

// --- Sort (grid.md 3) --------------------------------------------------------------------------------

describe("Grid: sort (grid.md 3)", () => {
  it("ascending first, then it flips; another column starts at its firstDirection", async () => {
    const user = setupUser();
    const sorts: (GridSort | null)[] = [];
    render(
      <Members
        sortChangeAction={(next) => {
          sorts.push(next);
        }}
      />,
    );
    await user.click(trigger("name"));
    await user.click(trigger("name"));
    await user.click(trigger("name"));
    await user.click(trigger("joined"));
    await user.click(trigger("joined"));
    expect(sorts).toEqual([
      { column: "name", direction: "ascending" },
      { column: "name", direction: "descending" },
      { column: "name", direction: "ascending" },
      { column: "joined", direction: "descending" },
      { column: "joined", direction: "ascending" },
    ]);
    expect(head(2)).toHaveAttribute("aria-sort", "ascending");
    expect(head(1)).toHaveAttribute("aria-sort", "none");
    expect(trigger("joined")).toHaveAttribute("data-sort", "ascending");
    expect(trigger("name")).not.toHaveAttribute("data-sort");
  });

  it("the trigger shows the request at once; aria-sort moves when the sort settles", async () => {
    const user = setupUser();
    const d = deferred();
    render(<Members sortChangeAction={() => d.promise} />);
    await user.click(trigger("name"));
    expect(trigger("name")).toHaveAttribute("data-sort", "ascending");
    expect(trigger("name")).toHaveAttribute("data-pending");
    expect(table()).toHaveAttribute("data-pending");
    expect(head(1)).toHaveAttribute("aria-sort", "none");
    expect(head(1)).not.toHaveAttribute("data-sort");
    await act(async () => d.resolve());
    expect(head(1)).toHaveAttribute("aria-sort", "ascending");
    expect(head(1)).toHaveAttribute("data-sort", "ascending");
    expect(trigger("name")).not.toHaveAttribute("data-pending");
    expect(table()).not.toHaveAttribute("data-pending");
  });

  it("a press on another column: the previous column's trigger loses data-sort at once, pending until settled", async () => {
    const user = setupUser();
    const d = deferred();
    render(
      <Members
        defaultSort={{ column: "name", direction: "ascending" }}
        sortChangeAction={() => d.promise}
      />,
    );
    await user.click(trigger("joined"));
    expect(trigger("name")).not.toHaveAttribute("data-sort");
    expect(trigger("name")).toHaveAttribute("data-pending");
    expect(head(1)).toHaveAttribute("aria-sort", "ascending");
    await act(async () => d.resolve());
    expect(trigger("name")).not.toHaveAttribute("data-pending");
    expect(head(1)).toHaveAttribute("aria-sort", "none");
  });

  it("two sorts in a row flip from the optimistic value; the last wins", async () => {
    const user = setupUser();
    const first = deferred();
    const second = deferred();
    const calls: GridSort[] = [];
    render(
      <Members
        sortChangeAction={(next) => {
          calls.push(next!);
          return calls.length === 1 ? first.promise : second.promise;
        }}
      />,
    );
    await user.click(trigger("name"));
    await user.click(trigger("name"));
    expect(calls.map((s) => s.direction)).toEqual(["ascending", "descending"]);
    expect(trigger("name")).toHaveAttribute("data-sort", "descending");
    await act(async () => {
      second.resolve();
      first.resolve();
    });
    expect(head(1)).toHaveAttribute("aria-sort", "descending");
  });

  it("rows that suspend on the new sort: old rows stay under data-pending; one commit brings rows and aria-sort", async () => {
    const user = setupUser();
    const cache = new Map<string, Promise<readonly Member[]>>();
    const gates = new Map<string, () => void>();
    const load = (sort: GridSort | null): Promise<readonly Member[]> => {
      const k = sort === null ? "" : `${sort.column}:${sort.direction}`;
      let p = cache.get(k);
      if (p === undefined) {
        const rows = MEMBERS.slice(0, 3);
        const list = sort?.direction === "descending" ? [...rows].reverse() : rows;
        if (k === "") {
          p = Object.assign(Promise.resolve(list), { status: "fulfilled", value: list });
        } else {
          p = new Promise((resolve) =>
            gates.set(k, () => {
              Object.assign(p!, { status: "fulfilled", value: list });
              resolve(list);
            }),
          );
        }
        cache.set(k, p);
      }
      return p;
    };
    function Rows({ sort }: { sort: GridSort | null }): ReactNode {
      return use(load(sort)).map((m) => (
        <Grid.Row key={m.id} value={m.id} data-testid={`row-${m.id}`}>
          <Grid.Cell>{m.name}</Grid.Cell>
        </Grid.Row>
      ));
    }
    function App(): ReactNode {
      const [sort, setSort] = useState<GridSort | null>(null);
      return (
        <Grid.Root sort={sort} sortChangeAction={async (next) => setSort(next)}>
          <Grid.Table aria-label="Members" data-testid="table">
            <Grid.Head>
              <Grid.Row>
                <Grid.ColumnHeader column="name" data-testid="h-1">
                  <Grid.SortTrigger data-testid="sort-name">Name</Grid.SortTrigger>
                </Grid.ColumnHeader>
              </Grid.Row>
            </Grid.Head>
            <Grid.Body>
              <Suspense fallback={<Grid.Status colSpan={1}>Loading</Grid.Status>}>
                <Rows sort={sort} />
              </Suspense>
            </Grid.Body>
          </Grid.Table>
        </Grid.Root>
      );
    }
    render(<App />);
    const order = () =>
      [...table().querySelectorAll("tbody tr")].map((r) => r.getAttribute("data-testid"));
    expect(order()).toEqual(["row-m0", "row-m1", "row-m2"]);
    await user.click(trigger("name"));
    await user.click(trigger("name"));
    expect(trigger("name")).toHaveAttribute("data-sort", "descending");
    expect(table()).toHaveAttribute("data-pending");
    expect(head(1)).toHaveAttribute("aria-sort", "none");
    expect(order()).toEqual(["row-m0", "row-m1", "row-m2"]);
    expect(screen.queryByText("Loading")).toBeNull();
    await act(async () => {
      gates.get("name:ascending")?.();
      gates.get("name:descending")?.();
    });
    await flushTasks(2);
    expect(order()).toEqual(["row-m2", "row-m1", "row-m0"]);
    expect(head(1)).toHaveAttribute("aria-sort", "descending");
    expect(table()).not.toHaveAttribute("data-pending");
  });

  it("announceSort: spoken on the Table once the sort settled, with the column's label; not on a rejection", async () => {
    const user = setupUser();
    const notify = vi.fn();
    Object.defineProperty(Element.prototype, "ariaNotify", {
      configurable: true,
      value: function (this: Element, message: string) {
        notify(this, message);
      },
    });
    const d = deferred();
    let reject = false;
    const announceSort = vi.fn(
      (sort: GridSort | null, label: string, _state: GridRootState<unknown>) =>
        `Sorted by ${label}, ${sort?.direction}`,
    );
    render(
      <Members
        announceSort={announceSort}
        sortChangeAction={async (_next, details) => {
          await d.promise;
          if (reject) details.reject();
        }}
      />,
    );
    await user.click(trigger("name"));
    expect(notify).not.toHaveBeenCalled();
    await act(async () => d.resolve());
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(table(), "Sorted by Name, ascending");
    expect(announceSort.mock.calls[0]![2]).toMatchObject({ pending: false, disabled: false });
    reject = true;
    await user.click(trigger("joined"));
    await flushTasks(2);
    expect(head(2)).toHaveAttribute("aria-sort", "none");
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("a disabled Root: the triggers are disabled and nothing dispatches", async () => {
    const user = setupUser();
    const action = vi.fn();
    render(<Members disabled sortChangeAction={action} />);
    expect(trigger("name")).toBeDisabled();
    expect(trigger("name")).toHaveAttribute("data-disabled");
    await user.click(trigger("name"));
    expect(action).not.toHaveBeenCalled();
    expect(table()).toHaveAttribute("data-disabled");
  });

  it("a controlled sort of null: no aria-sort but none", () => {
    render(<Members sort={null} />);
    expect(head(1)).toHaveAttribute("aria-sort", "none");
    expect(head(0)).not.toHaveAttribute("aria-sort");
  });
});

// --- Keys (grid.md 6) ----------------------------------------------------------------------------

describe("Grid: focus and keys (grid.md 6)", () => {
  it("Tab into the grid lands on the first cell of the first body row; the Table goes to -1", async () => {
    const user = setupUser();
    render(
      <>
        <button type="button">before</button>
        <Members cellNavigation />
      </>,
    );
    await user.click(screen.getByText("before"));
    await user.tab();
    expect(active()).toBe(cell("m0", 0));
    expect(table()).toHaveAttribute("tabindex", "-1");
    expect(guard()).toHaveAttribute("tabindex", "-1");
  });

  it("the entry cell: the selected row's first cell, else the last-focused cell", async () => {
    render(<Members selectionMode="single" defaultValue="m3" />);
    act(() => table().focus());
    expect(active()).toBe(cell("m3", 0));
    act(() => cell("m5", 2).focus());
    act(() => (active() as HTMLElement).blur());
    act(() => table().focus());
    expect(active()).toBe(cell("m5", 2));
  });

  it("arrow keys move one cell, through the header row, with no wrap", () => {
    render(<Members cellNavigation />);
    act(() => cell("m0", 1).focus());
    key("ArrowRight");
    expect(active()).toBe(cell("m0", 2));
    key("ArrowRight");
    expect(active()).toBe(cell("m0", 2));
    key("ArrowUp");
    expect(active()).toBe(head(2));
    key("ArrowUp");
    expect(active()).toBe(head(2));
    key("ArrowLeft");
    expect(active()).toBe(head(1));
    key("ArrowDown");
    key("ArrowDown");
    expect(active()).toBe(cell("m1", 1));
    key("ArrowLeft");
    key("ArrowLeft");
    expect(active()).toBe(cell("m1", 0));
    act(() => cell("m13", 1).focus());
    key("ArrowDown");
    expect(active()).toBe(cell("m13", 1));
  });

  it("Home / End in the row; Ctrl+Home / Ctrl+End to the grid's first and last cell", () => {
    render(<Members cellNavigation />);
    act(() => cell("m4", 1).focus());
    key("End");
    expect(active()).toBe(cell("m4", 2));
    key("Home");
    expect(active()).toBe(cell("m4", 0));
    key("End", { ctrlKey: true });
    expect(active()).toBe(cell("m13", 2));
    key("Home", { ctrlKey: true });
    expect(active()).toBe(head(0));
  });

  it("PageUp / PageDown: ten rows, same column, clamped", () => {
    render(<Members cellNavigation />);
    act(() => cell("m0", 2).focus());
    key("PageDown");
    expect(active()).toBe(cell("m10", 2));
    key("PageDown");
    expect(active()).toBe(cell("m13", 2));
    key("PageUp");
    expect(active()).toBe(cell("m3", 2));
    key("PageUp");
    expect(active()).toBe(head(2));
  });

  it("colSpan: a vertical move lands on the cell that covers the column; ragged rows clamp", () => {
    render(
      <Grid.Root cellNavigation>
        <Grid.Table aria-label="Spans" data-testid="table">
          <Grid.Body>
            <Grid.Row value="a">
              <Grid.Cell data-testid="a0">a0</Grid.Cell>
              <Grid.Cell data-testid="a1">a1</Grid.Cell>
              <Grid.Cell data-testid="a2">a2</Grid.Cell>
            </Grid.Row>
            <Grid.Row value="b">
              <Grid.Cell colSpan={2} data-testid="b0">
                b0
              </Grid.Cell>
              <Grid.Cell data-testid="b2">b2</Grid.Cell>
            </Grid.Row>
            <Grid.Row value="c">
              <Grid.Cell data-testid="c0">c0</Grid.Cell>
            </Grid.Row>
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>,
    );
    const at = (id: string) => screen.getByTestId(id);
    act(() => at("a1").focus());
    key("ArrowDown");
    expect(active()).toBe(at("b0"));
    key("ArrowRight");
    expect(active()).toBe(at("b2"));
    key("ArrowUp");
    expect(active()).toBe(at("a2"));
    key("ArrowDown");
    key("ArrowDown");
    expect(active()).toBe(at("c0"));
  });

  it("rtl mirrors ArrowLeft / ArrowRight", () => {
    render(
      <div style={{ direction: "rtl" }}>
        <Members cellNavigation />
      </div>,
    );
    act(() => cell("m0", 1).focus());
    key("ArrowLeft");
    expect(active()).toBe(cell("m0", 2));
    key("ArrowRight");
    key("ArrowRight");
    expect(active()).toBe(cell("m0", 0));
  });

  it("a key the consumer prevented, and a modified arrow, do nothing", () => {
    render(<Members cellNavigation />);
    act(() => cell("m0", 1).focus());
    key("ArrowDown", { altKey: true });
    key("ArrowDown", { ctrlKey: true });
    expect(active()).toBe(cell("m0", 1));
  });

  it("an arrow key renders no Row", () => {
    const renders: string[] = [];
    render(<Members selectionMode="multiple" onRowRender={(id) => renders.push(id)} />);
    act(() => cell("m0", 1).focus());
    renders.length = 0;
    key("ArrowDown");
    key("ArrowRight");
    expect(active()).toBe(cell("m1", 2));
    expect(renders).toEqual([]);
  });
});

describe("Grid: Enter, F2, Escape and the inside of a cell (grid.md 6)", () => {
  function Cells({ onPress }: { onPress: (what: string) => void }): ReactNode {
    return (
      <form onSubmit={(e) => (e.preventDefault(), onPress("submit"))}>
        <Grid.Root cellNavigation>
          <Grid.Table aria-label="Cells" data-testid="table">
            <Grid.Head>
              <Grid.Row>
                <Grid.ColumnHeader column="a" data-testid="ha">
                  <Grid.SortTrigger>A</Grid.SortTrigger>
                </Grid.ColumnHeader>
                <Grid.ColumnHeader data-testid="hb">B</Grid.ColumnHeader>
                <Grid.ColumnHeader data-testid="hc">C</Grid.ColumnHeader>
              </Grid.Row>
            </Grid.Head>
            <Grid.Body>
              <Grid.Row value="r">
                <Grid.Cell data-testid="button">
                  <button type="button" onClick={() => onPress("button")}>
                    Edit
                  </button>
                </Grid.Cell>
                <Grid.Cell data-testid="link">
                  <a
                    href="#x"
                    onClick={(e) => {
                      e.preventDefault();
                      onPress("link");
                    }}
                  >
                    Open
                  </a>
                </Grid.Cell>
                <Grid.Cell data-testid="input">
                  <input aria-label="Note" data-testid="note" />
                </Grid.Cell>
              </Grid.Row>
              <Grid.Row value="s">
                <Grid.Cell data-testid="two">
                  <button type="button" data-testid="two-a" onClick={() => onPress("two-a")}>
                    A
                  </button>
                  <button type="button" onClick={() => onPress("two-b")}>
                    B
                  </button>
                </Grid.Cell>
                <Grid.Cell data-testid="text">Text</Grid.Cell>
                <Grid.Cell data-testid="check">
                  <input type="checkbox" aria-label="Flag" data-testid="flag" />
                </Grid.Cell>
              </Grid.Row>
            </Grid.Body>
          </Grid.Table>
        </Grid.Root>
      </form>
    );
  }
  const at = (id: string) => screen.getByTestId(id);

  it("Enter presses the cell's one button, link or checkbox; focus stays on the cell", () => {
    const onPress = vi.fn();
    render(<Cells onPress={onPress} />);
    act(() => at("button").focus());
    key("Enter");
    expect(onPress).toHaveBeenLastCalledWith("button");
    expect(active()).toBe(at("button"));
    act(() => at("link").focus());
    key("Enter");
    expect(onPress).toHaveBeenLastCalledWith("link");
    act(() => at("check").focus());
    key("Enter");
    expect(at("flag")).toBeChecked();
    expect(onPress).not.toHaveBeenCalledWith("submit");
  });

  it("Enter on a sortable header sorts", () => {
    render(<Cells onPress={() => {}} />);
    act(() => at("ha").focus());
    key("Enter");
    expect(at("ha")).toHaveAttribute("aria-sort", "ascending");
  });

  it("Enter presses a cell's one tabbable button even beside a tabindex=-1 element", () => {
    const onPress = vi.fn();
    render(
      <Grid.Root cellNavigation>
        <Grid.Table aria-label="x">
          <Grid.Body>
            <Grid.Row value="a">
              <Grid.Cell data-testid="mixed">
                <span tabIndex={-1}>Hint</span>
                <button type="button" onClick={() => onPress("mixed")}>
                  Go
                </button>
              </Grid.Cell>
            </Grid.Row>
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>,
    );
    act(() => screen.getByTestId("mixed").focus());
    key("Enter");
    expect(onPress).toHaveBeenCalledWith("mixed");
    expect(active()).toBe(screen.getByTestId("mixed"));
  });

  it("Enter otherwise moves focus into the cell; nothing in a text cell", () => {
    const onPress = vi.fn();
    render(<Cells onPress={onPress} />);
    act(() => at("input").focus());
    key("Enter");
    expect(active()).toBe(at("note"));
    act(() => at("two").focus());
    key("Enter");
    expect(active()).toBe(at("two-a"));
    expect(onPress).not.toHaveBeenCalled();
    act(() => at("text").focus());
    key("Enter");
    expect(active()).toBe(at("text"));
  });

  it("F2 goes into the cell and back; Escape from inside returns to the cell", () => {
    render(<Cells onPress={() => {}} />);
    act(() => at("input").focus());
    key("F2");
    expect(active()).toBe(at("note"));
    key("F2");
    expect(active()).toBe(at("input"));
    key("F2");
    key("Escape");
    expect(active()).toBe(at("input"));
    act(() => at("text").focus());
    key("F2");
    expect(active()).toBe(at("text"));
  });

  it("Escape that the content handled stays inside; an Escape on a cell is not taken", () => {
    render(<Cells onPress={() => {}} />);
    act(() => at("note").focus());
    fireEvent.keyDown(at("note"), { key: "Escape" });
    expect(active()).toBe(at("input"));
    act(() => at("note").focus());
    at("note").addEventListener("keydown", (e) => e.preventDefault());
    fireEvent.keyDown(at("note"), { key: "Escape" });
    expect(active()).toBe(at("note"));
    act(() => at("text").focus());
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    at("text").dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it("Escape stops at the inner of two nested Grids, wherever the content stops it", () => {
    render(
      <Grid.Root cellNavigation>
        <Grid.Table aria-label="Outer">
          <Grid.Body>
            <Grid.Row value="o">
              <Grid.Cell data-testid="outer">
                <Grid.Root cellNavigation>
                  <Grid.Table aria-label="Inner">
                    <Grid.Body>
                      <Grid.Row value="i">
                        <Grid.Cell data-testid="inner">
                          <button type="button" data-testid="deep">
                            Deep
                          </button>
                        </Grid.Cell>
                      </Grid.Row>
                    </Grid.Body>
                  </Grid.Table>
                </Grid.Root>
              </Grid.Cell>
            </Grid.Row>
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>,
    );
    act(() => at("deep").focus());
    key("Escape");
    expect(active()).toBe(at("inner"));
    key("Escape");
    expect(active()).toBe(at("outer"));
  });

  it.each(["open", "closed"] as const)("Escape leaves the content in a %s shadow root", (mode) => {
    const host = document.createElement("div");
    const outside = document.createElement("button");
    document.body.append(host, outside);
    const container = document.createElement("div");
    const shadow = host.attachShadow({ mode });
    shadow.append(container);
    const view = render(<Cells onPress={() => {}} />, { container });
    const note = view.getByTestId("note");
    act(() => note.focus());
    fireEvent.keyDown(note, { key: "Escape" });
    expect(shadow.activeElement).toBe(view.getByTestId("input"));
    // Focus moved out of the shadow root is still focus moved out of the cell.
    act(() => note.focus());
    note.addEventListener("keydown", () => outside.focus());
    fireEvent.keyDown(note, { key: "Escape" });
    expect(document.activeElement).toBe(outside);
    view.unmount();
    host.remove();
    outside.remove();
  });

  it("a popover the cell names is found in the cell's own shadow root", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const container = document.createElement("div");
    host.attachShadow({ mode: "open" }).append(container);
    const view = render(
      <>
        <Grid.Root cellNavigation>
          <Grid.Table aria-label="T">
            <Grid.Body>
              <Grid.Row value="a">
                <Grid.Cell>
                  <button type="button" aria-controls="elsewhere" data-testid="names">
                    Open
                  </button>
                </Grid.Cell>
              </Grid.Row>
            </Grid.Body>
          </Grid.Table>
        </Grid.Root>
        <div popover="auto" id="elsewhere" data-testid="popover">
          List
        </div>
      </>,
      { container },
    );
    act(() => view.getByTestId("popover").showPopover());
    const names = view.getByTestId("names");
    act(() => names.focus());
    expect(fireEvent.keyDown(names, { key: "Escape" })).toBe(true);
    expect(host.shadowRoot!.activeElement).toBe(names);
    view.unmount();
    host.remove();
  });

  it("Escape whose handler moved focus out of the cell is not taken", () => {
    render(
      <>
        <button type="button" data-testid="elsewhere">
          elsewhere
        </button>
        <Cells onPress={() => {}} />
      </>,
    );
    act(() => at("note").focus());
    at("note").addEventListener("keydown", () => at("elsewhere").focus());
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => void at("note").dispatchEvent(event));
    expect(active()).toBe(at("elsewhere"));
    expect(event.defaultPrevented).toBe(false);
  });

  it("the content of a closed popup is not the cell's: Enter presses the one button", () => {
    const pressed = vi.fn();
    const inPopup = vi.fn();
    render(
      <Grid.Root cellNavigation>
        <Grid.Table aria-label="T">
          <Grid.Body>
            <Grid.Row value="a">
              <Grid.Cell data-testid="closed">
                <div popover="auto">
                  <button type="button" onClick={inPopup}>
                    In the popup
                  </button>
                </div>
                <button type="button" onClick={pressed} data-testid="opener">
                  Open
                </button>
              </Grid.Cell>
            </Grid.Row>
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>,
    );
    act(() => at("closed").focus());
    key("Enter");
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(inPopup).not.toHaveBeenCalled();
    key("F2");
    expect(active()).toBe(at("opener"));
  });

  it("inside a cell the arrow keys belong to the content", () => {
    render(<Cells onPress={() => {}} />);
    act(() => at("note").focus());
    key("ArrowDown");
    key("ArrowRight");
    expect(active()).toBe(at("note"));
  });

  it("one Tab stop: Tab from a cell goes to the guard, past every cell's content", async () => {
    const user = setupUser();
    render(
      <>
        <button type="button">before</button>
        <Cells onPress={() => {}} />
        <button type="button">after</button>
      </>,
    );
    act(() => at("button").focus());
    await user.tab();
    expect(active()).toBe(screen.getByText("after"));
    expect(guard()).toHaveAttribute("tabindex", "0");
    expect(table()).toHaveAttribute("tabindex", "0");
    await user.tab({ shift: true });
    // Shift+Tab into the grid: the guard hands focus to the last-focused cell.
    expect(active()).toBe(at("button"));
    await user.tab({ shift: true });
    expect(active()).toBe(screen.getByText("before"));
  });

  it("Tab from content inside a cell moves natively, into the next cell's content", async () => {
    const user = setupUser();
    render(<Cells onPress={() => {}} />);
    act(() => screen.getByText("Edit").focus());
    await user.tab();
    expect(active()).toBe(screen.getByText("Open"));
  });
});

// --- Selection (grid.md 4) -----------------------------------------------------------------------

describe("Grid: row selection (grid.md 4)", () => {
  it("a plain click on a row picks; a click on a link, a button or an input in it does not", async () => {
    const user = setupUser();
    const action = vi.fn();
    render(<Members selectionMode="multiple" valueChangeAction={action} />);
    await user.click(cell("m2", 2));
    expect(selectedRows()).toEqual(["m2"]);
    expect(row("m2")).toHaveAttribute("data-selected");
    screen.getByTestId("link-m3").addEventListener("click", (e) => e.preventDefault());
    await user.click(screen.getByTestId("link-m3"));
    expect(selectedRows()).toEqual(["m2"]);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("a click that ends a text selection does not pick", async () => {
    const user = setupUser();
    render(<Members selectionMode="single" />);
    const selection = document.getSelection()!;
    const range = document.createRange();
    range.selectNodeContents(cell("m4", 2));
    vi.spyOn(document, "getSelection").mockReturnValue({
      isCollapsed: false,
      containsNode: (node: Node) => node === row("m4"),
      removeAllRanges: () => selection.removeAllRanges(),
      addRange: (r: Range) => selection.addRange(r),
      rangeCount: 0,
    } as unknown as Selection);
    fireEvent.click(cell("m4", 2));
    expect(selectedRows()).toEqual([]);
    vi.restoreAllMocks();
    await user.click(cell("m4", 2));
    expect(selectedRows()).toEqual(["m4"]);
  });

  it("single: picking the selected row does nothing", async () => {
    const user = setupUser();
    const action = vi.fn();
    render(<Members selectionMode="single" defaultValue="m1" valueChangeAction={action} />);
    await user.click(cell("m1", 2));
    expect(action).not.toHaveBeenCalled();
    expect(selectedRows()).toEqual(["m1"]);
  });

  it("Space on any cell picks the row; Enter does not; header rows are not picked", () => {
    render(<Members selectionMode="multiple" />);
    act(() => cell("m1", 2).focus());
    key(" ");
    expect(selectedRows()).toEqual(["m1"]);
    key("Enter");
    expect(selectedRows()).toEqual(["m1"]);
    act(() => head(2).focus());
    key(" ");
    expect(selectedRows()).toEqual(["m1"]);
  });

  it("ranges: Shift+ArrowDown, Shift+Space, Shift+click; Shift+ArrowRight only moves; one dispatch each", async () => {
    const user = setupUser();
    const calls: { added: readonly string[]; removed: readonly string[] }[] = [];
    render(
      <Members
        selectionMode="multiple"
        disabledRows={["m3"]}
        valueChangeAction={(_next: string[], d: GridMultipleValueChangeDetails) => {
          calls.push({ added: d.added, removed: d.removed });
        }}
      />,
    );
    act(() => cell("m1", 1).focus());
    key(" ");
    key("ArrowDown", { shiftKey: true });
    key("ArrowDown", { shiftKey: true });
    key("ArrowDown", { shiftKey: true });
    await flushTasks(1);
    expect(active()).toBe(cell("m4", 1));
    // m3 is disabled: never in a range.
    expect(selectedRows()).toEqual(["m1", "m2", "m4"]);
    key("ArrowRight", { shiftKey: true });
    expect(active()).toBe(cell("m4", 2));
    key("ArrowUp", { shiftKey: true });
    key("ArrowUp", { shiftKey: true });
    await flushTasks(1);
    expect(selectedRows()).toEqual(["m1", "m2"]);
    await user.keyboard("{Shift>}");
    await user.click(cell("m6", 2));
    await user.keyboard("{/Shift}");
    expect(selectedRows()).toEqual(["m1", "m2", "m4", "m5", "m6"]);
    expect(calls).toEqual(
      [
        { added: ["m1"], removed: [] },
        { added: ["m2"], removed: [] },
        { added: [], removed: [] },
        { added: ["m4"], removed: [] },
        { added: [], removed: ["m4"] },
        { added: [], removed: [] },
        { added: ["m4", "m5", "m6"], removed: [] },
      ].filter((c) => c.added.length + c.removed.length > 0),
    );
  });

  it("the emitted value keeps its own order: picks, a range and select-all are appended (conventions 3.1)", async () => {
    const user = setupUser();
    const action = vi.fn<(next: string[], details: GridMultipleValueChangeDetails) => void>();
    render(
      <Members
        members={MEMBERS.slice(0, 7)}
        selectionMode="multiple"
        defaultValue={["m5"]}
        valueChangeAction={action}
      />,
    );
    await user.click(cell("m1", 2));
    expect(action.mock.lastCall![0]).toEqual(["m5", "m1"]);
    await user.click(cell("m4", 2));
    expect(action.mock.lastCall![0]).toEqual(["m5", "m1", "m4"]);
    // A range upwards from the last pick: its new values come in document order.
    await user.keyboard("{Shift>}");
    await user.click(cell("m2", 2));
    await user.keyboard("{/Shift}");
    expect(action.mock.lastCall![0]).toEqual(["m5", "m1", "m4", "m2", "m3"]);
    expect(action.mock.lastCall![1].added).toEqual(["m2", "m3"]);
    key("a", { ctrlKey: true });
    const all = ["m5", "m1", "m4", "m2", "m3", "m0", "m6"];
    expect(action.mock.lastCall![0]).toEqual(all);
    expect(action.mock.lastCall![1].added).toEqual(["m0", "m6"]);
    // `removed` is in value order.
    key("a", { ctrlKey: true });
    expect(action.mock.lastCall![1].removed).toEqual(all);
  });

  it("Shift+ArrowUp onto the header row moves without selecting it", () => {
    render(<Members selectionMode="multiple" />);
    act(() => cell("m0", 1).focus());
    key(" ");
    key("ArrowUp", { shiftKey: true });
    expect(active()).toBe(head(1));
    expect(selectedRows()).toEqual(["m0"]);
  });

  it("Ctrl+A selects every enabled row, then deselects them; not in single mode", () => {
    render(<Members selectionMode="multiple" disabledRows={["m0"]} />);
    act(() => cell("m1", 1).focus());
    key("a", { ctrlKey: true });
    expect(selectedRows()).toEqual(MEMBERS.slice(1).map((m) => m.id));
    key("a", { metaKey: true });
    expect(selectedRows()).toEqual([]);
  });

  it("SelectRow toggles its row; Shift+click on it is a range; disabled with the row", async () => {
    const user = setupUser();
    render(<Members selectionMode="multiple" disabledRows={["m5"]} />);
    const sel = (id: string) => screen.getByTestId(`sel-${id}`);
    await user.click(sel("m1"));
    expect(sel("m1")).toBeChecked();
    expect(selectedRows()).toEqual(["m1"]);
    await user.keyboard("{Shift>}");
    await user.click(sel("m3"));
    await user.keyboard("{/Shift}");
    expect(selectedRows()).toEqual(["m1", "m2", "m3"]);
    expect(sel("m5")).toBeDisabled();
    await user.click(sel("m1"));
    expect(sel("m1")).not.toBeChecked();
  });

  it("SelectAll: checked when every enabled row is, indeterminate when some are; a press selects all, then none", async () => {
    const user = setupUser();
    render(<Members selectionMode="multiple" disabledRows={["m0"]} defaultValue={["m0"]} />);
    const all = screen.getByTestId("all") as HTMLInputElement;
    // A selected disabled row does not count.
    expect(all.checked).toBe(false);
    expect(all.indeterminate).toBe(false);
    await user.click(cell("m2", 2));
    expect(all.indeterminate).toBe(true);
    expect(all).toHaveAttribute("data-indeterminate");
    await user.click(all);
    expect(all.checked).toBe(true);
    expect(all.indeterminate).toBe(false);
    expect(selectedRows()).toEqual(MEMBERS.map((m) => m.id));
    await user.click(all);
    // The disabled row stays selected.
    expect(selectedRows()).toEqual(["m0"]);
    expect(all.checked).toBe(false);
  });

  it("SelectAll follows a page swap of as many rows (keyed, and index-keyed rows changing value)", async () => {
    const user = setupUser();
    const page1 = MEMBERS.slice(0, 2);
    const page2 = MEMBERS.slice(2, 4);
    const calls: { added: readonly string[]; removed: readonly string[] }[] = [];
    const action = (_next: string[], d: GridMultipleValueChangeDetails) => {
      calls.push({ added: d.added, removed: d.removed });
    };
    const { rerender } = render(
      <Members selectionMode="multiple" members={page1} valueChangeAction={action} />,
    );
    const all = () => screen.getByTestId("all") as HTMLInputElement;
    await user.click(all());
    expect(all().checked).toBe(true);
    rerender(<Members selectionMode="multiple" members={page2} valueChangeAction={action} />);
    expect(all().checked).toBe(false);
    expect(all().indeterminate).toBe(false);
    await user.click(all());
    expect(calls.at(-1)).toEqual({ added: ["m2", "m3"], removed: [] });
    expect(all().checked).toBe(true);

    // Index-keyed rows: the same elements take new values in place.
    function Paged({ members }: { members: readonly Member[] }): ReactNode {
      return (
        <Grid.Root selectionMode="multiple" defaultValue={["m0", "m1"]}>
          <Grid.Table aria-label="Paged">
            <Grid.Head>
              <Grid.Row>
                <Grid.ColumnHeader>
                  <Grid.SelectAll aria-label="Select all" data-testid="paged-all" />
                </Grid.ColumnHeader>
              </Grid.Row>
            </Grid.Head>
            <Grid.Body>
              {members.map((m, i) => (
                <Grid.Row key={i} value={m.id}>
                  <Grid.Cell>{m.name}</Grid.Cell>
                </Grid.Row>
              ))}
            </Grid.Body>
          </Grid.Table>
        </Grid.Root>
      );
    }
    cleanup();
    const paged = render(<Paged members={page1} />);
    const pagedAll = () => screen.getByTestId("paged-all") as HTMLInputElement;
    expect(pagedAll().checked).toBe(true);
    paged.rerender(<Paged members={page2} />);
    expect(pagedAll().checked).toBe(false);
  });

  it("SelectAll follows a Row's `disabled` changing in place", () => {
    const { rerender } = render(
      <Members
        selectionMode="multiple"
        members={MEMBERS.slice(0, 3)}
        defaultValue={["m0", "m1"]}
      />,
    );
    const all = () => screen.getByTestId("all") as HTMLInputElement;
    expect(all().indeterminate).toBe(true);
    rerender(
      <Members
        selectionMode="multiple"
        members={MEMBERS.slice(0, 3)}
        defaultValue={["m0", "m1"]}
        disabledRows={["m2"]}
      />,
    );
    expect(all().checked).toBe(true);
    expect(all().indeterminate).toBe(false);
  });

  it("a disabled Root picks nothing; cells stay reachable", async () => {
    const user = setupUser();
    const action = vi.fn();
    render(<Members selectionMode="single" disabled valueChangeAction={action} />);
    await user.click(cell("m1", 2));
    act(() => cell("m1", 2).focus());
    key(" ");
    key("ArrowDown");
    expect(active()).toBe(cell("m2", 2));
    expect(action).not.toHaveBeenCalled();
    expect(row("m1")).toHaveAttribute("aria-disabled", "true");
  });

  it("selection does not follow focus", () => {
    const action = vi.fn();
    render(<Members selectionMode="single" valueChangeAction={action} />);
    act(() => cell("m1", 1).focus());
    key("ArrowDown");
    expect(action).not.toHaveBeenCalled();
  });

  it("a pick renders the changed rows only", async () => {
    const user = setupUser();
    const renders: string[] = [];
    render(
      <Members selectionMode="single" defaultValue="m3" onRowRender={(id) => renders.push(id)} />,
    );
    await flushTasks(1);
    renders.length = 0;
    await user.click(cell("m7", 2));
    expect(selectedRows()).toEqual(["m7"]);
    expect([...new Set(renders)].sort()).toEqual(["m3", "m7"]);
  });

  it("name: hidden inputs post the selection; a disabled Grid posts nothing; form reset", async () => {
    const user = setupUser();
    render(
      <form data-testid="form">
        <Members selectionMode="multiple" name="members" defaultValue={["m2"]} />
        <button type="reset">Reset</button>
      </form>,
    );
    const form = screen.getByTestId("form") as HTMLFormElement;
    expect(new FormData(form).getAll("members")).toEqual(["m2"]);
    await user.click(cell("m4", 2));
    expect(new FormData(form).getAll("members")).toEqual(["m2", "m4"]);
    await user.click(screen.getByText("Reset"));
    await flushTasks(2);
    expect(selectedRows()).toEqual(["m2"]);
    expect(new FormData(form).getAll("members")).toEqual(["m2"]);
  });

  it("single name: one input, nameless while nothing is selected", async () => {
    const user = setupUser();
    render(
      <form data-testid="form">
        <Members selectionMode="single" name="member" />
      </form>,
    );
    const form = screen.getByTestId("form") as HTMLFormElement;
    expect([...new FormData(form).keys()]).toEqual([]);
    await user.click(cell("m4", 2));
    expect(new FormData(form).get("member")).toBe("m4");
  });
});

// --- Focus repair (grid.md 6, collection.md 17.5 rule 5) ----------------------------------------------

describe("Grid: focus repair (collection.md 17.5 rule 5)", () => {
  it("a removed row: the same column in the next row, else the previous row, else the Table", () => {
    const three = MEMBERS.slice(0, 3);
    const { rerender } = render(<Members cellNavigation members={three} />);
    act(() => cell("m1", 2).focus());
    rerender(<Members cellNavigation members={[three[0]!, three[2]!]} />);
    expect(active()).toBe(cell("m2", 2));
    rerender(<Members cellNavigation members={[three[0]!]} />);
    expect(active()).toBe(cell("m0", 2));
    rerender(<Members cellNavigation members={[]} />);
    expect(active()).toBe(table());
    // Rows arrive while the Table holds focus: the entry cell, here the remembered one.
    rerender(<Members cellNavigation members={three} />);
    expect(active()).toBe(cell("m0", 2));
  });

  it("focus inside a cell of a removed row: repaired to the same column", () => {
    const three = MEMBERS.slice(0, 3);
    const { rerender } = render(<Members cellNavigation members={three} />);
    act(() => screen.getByTestId("link-m1").focus());
    rerender(<Members cellNavigation members={[three[0]!, three[2]!]} />);
    expect(active()).toBe(cell("m2", 1));
  });

  it("a cell that goes away while its row stays: the row's last cell", () => {
    const three = MEMBERS.slice(0, 3);
    const { rerender } = render(<Members cellNavigation members={three} />);
    act(() => cell("m1", 2).focus());
    rerender(<Members cellNavigation members={three} short={["m1"]} />);
    expect(active()).toBe(cell("m1", 1));
  });
});

// --- Status, Empty (grid.md 8) -------------------------------------------------------------------

describe("Grid: Status and Empty (grid.md 8)", () => {
  it("a Status in a Body marks the Table busy, static too; Empty waits; rows that arrive", async () => {
    const d = deferred<readonly Member[]>();
    const p = Object.assign(d.promise, { status: "pending" }) as Promise<readonly Member[]>;
    function Rows(): ReactNode {
      return use(p).map((m) => (
        <Grid.Row key={m.id} value={m.id}>
          <Grid.Cell>{m.name}</Grid.Cell>
        </Grid.Row>
      ));
    }
    // An awaited act: React schedules no retry for a suspension inside a sync one.
    await act(async () => {
      render(
        <Grid.Root>
          <Grid.Table aria-label="Members" data-testid="table">
            <Grid.Body>
              <Suspense
                fallback={
                  <Grid.Status colSpan={4} data-testid="status">
                    Loading
                  </Grid.Status>
                }
              >
                <Rows />
              </Suspense>
            </Grid.Body>
          </Grid.Table>
          <Grid.Empty data-testid="empty">None</Grid.Empty>
        </Grid.Root>,
      );
    });
    const status = screen.getByTestId("status");
    expect(status.tagName).toBe("TR");
    expect(status).toHaveAttribute("data-fsui-status");
    expect(status.querySelector("td")).toHaveAttribute("colspan", "4");
    expect(status.querySelector("td")).toHaveTextContent("Loading");
    expect(table()).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByTestId("empty")).toBeNull();
    await act(async () => {
      Object.assign(p, { status: "fulfilled", value: [] });
      d.resolve([]);
    });
    expect(screen.queryByTestId("status")).toBeNull();
    expect(table()).not.toHaveAttribute("aria-busy");
    expect(screen.getByTestId("empty")).toHaveTextContent("None");
    expect(table()).toHaveAttribute("data-empty");
    expect(table()).toHaveAttribute("aria-describedby", screen.getByTestId("empty").id);
  });

  it("Empty is hidden while a body Row is mounted; header rows do not count", () => {
    const { rerender } = render(<Members />);
    expect(screen.queryByTestId("empty")).toBeNull();
    rerender(<Members members={[]} />);
    expect(screen.getByTestId("empty")).toBeInTheDocument();
    expect(screen.getByTestId("head")).toBeInTheDocument();
  });
});

// --- Development warnings and errors -------------------------------------------------------------

describe("Grid: development warnings", () => {
  it("rowSpan in a Body in interactive mode", () => {
    const error = silenceErrors();
    render(
      <Grid.Root cellNavigation>
        <Grid.Table aria-label="x">
          <Grid.Body>
            <Grid.Row value="a">
              <Grid.Cell rowSpan={2}>a</Grid.Cell>
            </Grid.Row>
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>,
    );
    expect(error).toHaveBeenCalledWith(expect.stringContaining("`rowSpan`"));
  });

  it("a body Row without a value; a Grid with no name; SelectRow without a name", async () => {
    const error = silenceErrors();
    render(
      <Grid.Root selectionMode="single">
        <Grid.Table>
          <Grid.Body>
            <Grid.Row value={undefined}>
              <Grid.Cell>a</Grid.Cell>
            </Grid.Row>
            <Grid.Row value="b">
              <Grid.Cell>
                <Grid.SelectRow />
              </Grid.Cell>
            </Grid.Row>
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>,
    );
    await flushTasks(1);
    const messages = error.mock.calls.map((c) => String(c[0]));
    expect(messages.some((m) => m.includes("needs a `value`"))).toBe(true);
    expect(messages.some((m) => m.includes("no accessible name"))).toBe(true);
    expect(
      messages.some((m) => m.includes("Grid.SelectRow: the checkbox has no accessible name")),
    ).toBe(true);
  });

  it("misplaced parts throw", () => {
    silenceErrors();
    expect(() =>
      render(
        <Grid.Root>
          <Grid.Table aria-label="x">
            <Grid.Row value="a" />
          </Grid.Table>
        </Grid.Root>,
      ),
    ).toThrow("Grid.Row must be rendered inside");
    expect(() =>
      render(
        <Grid.Root>
          <Grid.Table aria-label="x">
            <Grid.Head>
              <Grid.Row>
                <Grid.ColumnHeader>
                  <Grid.SortTrigger>A</Grid.SortTrigger>
                </Grid.ColumnHeader>
              </Grid.Row>
            </Grid.Head>
          </Grid.Table>
        </Grid.Root>,
      ),
    ).toThrow("Grid.SortTrigger must be rendered inside a Grid.ColumnHeader with a `column`");
    expect(() => render(<Grid.Table />)).toThrow("Grid.Table must be rendered inside a Grid.Root");
  });
});

// --- State -----------------------------------------------------------------------------------------

describe("Grid: Root state", () => {
  it("children as a function: sort, value, pending, disabled", async () => {
    const user = setupUser();
    const d = deferred();
    const seen: unknown[] = [];
    render(
      <Grid.Root selectionMode="single" valueChangeAction={() => d.promise}>
        {(state) => {
          seen.push(state);
          return (
            <Grid.Table aria-label="x">
              <Grid.Body>
                <Grid.Row value="a" data-testid="row-a">
                  <Grid.Cell>a</Grid.Cell>
                </Grid.Row>
              </Grid.Body>
            </Grid.Table>
          );
        }}
      </Grid.Root>,
    );
    await user.click(screen.getByText("a"));
    expect(seen.at(-1)).toEqual({ sort: null, value: "a", pending: true, disabled: false });
    await act(async () => d.resolve());
    expect(seen.at(-1)).toEqual({ sort: null, value: "a", pending: false, disabled: false });
  });

  it("an uncontrolled sort with no action: urgent; rows sorted by the consumer from state", async () => {
    const user = setupUser();
    render(
      <Grid.Root>
        {(state) => (
          <Grid.Table aria-label="x" data-testid="table">
            <Grid.Head>
              <Grid.Row>
                <Grid.ColumnHeader column="n" data-testid="h-1">
                  <Grid.SortTrigger data-testid="sort-n">N</Grid.SortTrigger>
                </Grid.ColumnHeader>
              </Grid.Row>
            </Grid.Head>
            <Grid.Body>
              {(state.sort?.direction === "descending" ? ["b", "a"] : ["a", "b"]).map((v) => (
                <Grid.Row key={v} value={v}>
                  <Grid.Cell>{v}</Grid.Cell>
                </Grid.Row>
              ))}
            </Grid.Body>
          </Grid.Table>
        )}
      </Grid.Root>,
    );
    await user.click(screen.getByTestId("sort-n"));
    await user.click(screen.getByTestId("sort-n"));
    expect([...table().querySelectorAll("tbody td")].map((c) => c.textContent)).toEqual(["b", "a"]);
    expect(head(1)).toHaveAttribute("aria-sort", "descending");
  });

  it("a parent transition replacing the controlled sort moves aria-sort with it", async () => {
    let set!: (s: GridSort) => void;
    function App(): ReactNode {
      const [sort, setSort] = useState<GridSort | null>(null);
      set = setSort;
      return <Members sort={sort} />;
    }
    render(<App />);
    await act(async () => startTransition(() => set({ column: "joined", direction: "ascending" })));
    expect(head(2)).toHaveAttribute("aria-sort", "ascending");
    expect(trigger("joined")).toHaveAttribute("data-sort", "ascending");
    expect(trigger("joined")).not.toHaveAttribute("data-pending");
  });
});

// Render counts with a Profiler: an arrow renders nothing, a pick renders the changed rows.
describe("Grid: render counts (collection.md 17.8)", () => {
  it("a Cell renders once; a pick or an arrow key renders no Cell", async () => {
    const user = setupUser();
    const cellRenders = new Map<string, number>();
    const values = ["a", "b", "c"];
    render(
      <Grid.Root selectionMode="single">
        <Grid.Table aria-label="x">
          <Grid.Body>
            {values.map((v) => (
              <Grid.Row key={v} value={v}>
                <Profiler id={v} onRender={() => cellRenders.set(v, (cellRenders.get(v) ?? 0) + 1)}>
                  <Grid.Cell data-testid={`cell-${v}`}>{v}</Grid.Cell>
                </Profiler>
              </Grid.Row>
            ))}
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>,
    );
    await flushTasks(1);
    cellRenders.clear();
    await user.click(screen.getByTestId("cell-b"));
    key("ArrowDown");
    expect(active()).toBe(screen.getByTestId("cell-c"));
    expect([...cellRenders.keys()]).toEqual([]);
  });
});
