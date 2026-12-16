// Server HTML and hydration of a Grid (design/components/grid.md 8, design/collection.md 17.9,
// 17.11): the registry settles with a body `<tr>` as the item element, and a `<Suspense>` in a
// `Body` that hydrates late keeps its server rows through the first commit, a pick and a sort
// elsewhere. Each late-boundary row fails when the fallback shows or React reports a recoverable
// error.
import { act, screen } from "@testing-library/react";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  Gate,
  deferred,
  flushTasks,
  fulfilledPromise,
  hydrateFromServer,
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
import { Grid } from "./index.js";
import type { GridRootProps } from "./index.js";

const row = (value: string) => screen.getByTestId(`row-${value}`);
const table = () => screen.getByTestId("table");

function Row({ value }: { value: string }): ReactNode {
  return (
    <Grid.Row value={value} data-testid={`row-${value}`}>
      <Grid.Cell data-testid={`cell-${value}`}>{value}</Grid.Cell>
    </Grid.Row>
  );
}

type MembersProps = { gate: Promise<void>; empty?: boolean } & Omit<GridRootProps, "children">;

/** Two Bodies: the first hydrates with the shell, the second behind a gate. */
function Members({ gate, empty = true, ...root }: MembersProps): ReactNode {
  return (
    <Grid.Root {...(root as GridRootProps)}>
      <Grid.Table aria-label="Members" data-testid="table">
        <Grid.Head>
          <Grid.Row>
            <Grid.ColumnHeader column="name" data-testid="h-name">
              <Grid.SortTrigger data-testid="sort-name">Name</Grid.SortTrigger>
            </Grid.ColumnHeader>
          </Grid.Row>
        </Grid.Head>
        <Grid.Body>
          <Row value="ann" />
          <Row value="bob" />
        </Grid.Body>
        <Grid.Body>
          <Suspense fallback={<Grid.Status colSpan={1}>Loading</Grid.Status>}>
            <Gate promise={gate}>
              <Row value="cid" />
              <Row value="dee" />
            </Gate>
          </Suspense>
        </Grid.Body>
      </Grid.Table>
      {empty && <Grid.Empty>Nobody</Grid.Empty>}
    </Grid.Root>
  );
}

async function hydrateMembers(props: Omit<MembersProps, "gate">) {
  const g = hydrationGate();
  const result = await hydrateLate(
    <Members gate={fulfilledPromise()} {...props} />,
    <Members gate={g.promise} {...props} />,
  );
  return { ...result, gate: g };
}

async function finishReal(
  { sawFallback, errors, gate }: Awaited<ReturnType<typeof hydrateMembers>>,
  converged: () => void = () => {},
): Promise<void> {
  expect(sawFallback()).toBe(false);
  expect(isHydrated(row("cid"))).toBe(false);
  await withRealScheduler(async () => {
    gate.open();
    await eventually(() => {
      expect(isHydrated(row("cid"))).toBe(true);
      converged();
    });
  });
  expect(sawFallback()).toBe(false);
  expect(errors).toEqual([]);
}

describe("Grid: server rendering and settling (grid.md 8, collection.md 17.9)", () => {
  it("rows hydrated with the shell: settled at the first commit, not busy, not empty", async () => {
    await hydrateFromServer(
      <Grid.Root selectionMode="single" defaultValue="b">
        <Grid.Table aria-label="x" data-testid="table">
          <Grid.Body>
            <Row value="a" />
            <Row value="b" />
          </Grid.Body>
        </Grid.Table>
        <Grid.Empty data-testid="empty">None</Grid.Empty>
      </Grid.Root>,
    );
    expect(table()).not.toHaveAttribute("aria-busy");
    expect(table()).not.toHaveAttribute("data-empty");
    expect(screen.queryByTestId("empty")).toBeNull();
    expect(row("b")).toHaveAttribute("aria-selected", "true");
  });

  it.each([{ interactive: false }, { interactive: true }])(
    "an empty server table is not empty until hydrated, then Empty shows (interactive $interactive)",
    async ({ interactive }) => {
      const ui = (
        <Grid.Root cellNavigation={interactive}>
          <Grid.Table aria-label="x" data-testid="table">
            <Grid.Body />
          </Grid.Table>
          <Grid.Empty data-testid="empty">None</Grid.Empty>
        </Grid.Root>
      );
      const host = document.createElement("div");
      const { renderToString } = await import("react-dom/server");
      host.innerHTML = renderToString(ui);
      // A static Grid is a document table: never busy before a Status registers (grid.md 8);
      // an interactive one is busy until its registry settles (collection.md 17.9).
      if (interactive) expect(host.querySelector("table")).toHaveAttribute("aria-busy", "true");
      else expect(host.querySelector("table")).not.toHaveAttribute("aria-busy");
      expect(host.querySelector("table")).not.toHaveAttribute("data-empty");
      expect(host.textContent).not.toContain("None");
      await hydrateFromServer(ui);
      expect(screen.getByTestId("empty")).toBeInTheDocument();
      expect(table()).toHaveAttribute("data-empty");
    },
  );

  it("the Table took focus before hydration: it hands focus to the entry cell", async () => {
    await hydrateFromServer(
      <Grid.Root cellNavigation>
        <Grid.Table aria-label="x" data-testid="table">
          <Grid.Body>
            <Row value="a" />
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>,
      {
        mutate: (container) => {
          container.querySelector("table")!.focus();
        },
      },
    );
    expect(document.activeElement).toBe(screen.getByTestId("cell-a"));
  });
});

describe("Grid: a dehydrated Body boundary keeps its server HTML (collection.md 17.11)", () => {
  it.each([
    { empty: true, cellNavigation: false },
    { empty: false, cellNavigation: false },
    { empty: true, cellNavigation: true },
  ])("hydration alone (Empty $empty, cellNavigation $cellNavigation)", async (parts) => {
    const h = await hydrateMembers(parts);
    expect(row("cid")).toBeInTheDocument();
    // Busy while the boundary holds server HTML in interactive mode only (grid.md 8).
    if (parts.cellNavigation) expect(table()).toHaveAttribute("aria-busy", "true");
    else expect(table()).not.toHaveAttribute("aria-busy");
    expect(screen.queryByText("Nobody")).toBeNull();
    await act(async () => h.gate.open());
    await flushTasks(2);
    expect(h.sawFallback()).toBe(false);
    expect(h.errors).toEqual([]);
    expect(isHydrated(row("cid"))).toBe(true);
    expect(table()).not.toHaveAttribute("aria-busy");
  });

  it("a pick during the window; the late rows show the current selection once hydrated", async () => {
    const d = deferred();
    const h = await hydrateMembers({
      selectionMode: "single",
      defaultValue: "cid",
      valueChangeAction: () => d.promise,
    } as Omit<MembersProps, "gate">);
    await withRealScheduler(async () => {
      nativeClick(screen.getByTestId("cell-bob"));
      await eventually(() => {
        expect(row("bob")).toHaveAttribute("aria-selected", "true");
        expect(row("bob")).toHaveAttribute("data-pending");
      });
      expect(h.sawFallback()).toBe(false);
      d.resolve();
      await realTime();
    });
    await finishReal(h, () => {
      expect(row("bob")).not.toHaveAttribute("data-pending");
      expect(row("cid")).toHaveAttribute("aria-selected", "false");
    });
  });

  it("a sort during the window: the trigger flips at once; aria-sort once the boundary hydrated", async () => {
    const h = await hydrateMembers({ sortChangeAction: async () => {} });
    await withRealScheduler(async () => {
      nativeClick(screen.getByTestId("sort-name"));
      await eventually(() =>
        expect(screen.getByTestId("sort-name")).toHaveAttribute("data-sort", "ascending"),
      );
      expect(h.sawFallback()).toBe(false);
      await realTime();
    });
    await finishReal(h, () => {
      expect(screen.getByTestId("h-name")).toHaveAttribute("aria-sort", "ascending");
      expect(screen.getByTestId("sort-name")).not.toHaveAttribute("data-pending");
    });
  });
});
