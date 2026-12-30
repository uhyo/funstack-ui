"use client";
import { Suspense, ViewTransition, use, useDeferredValue, useState } from "react";
import { Grid } from "@funstack/ui/grid";
import type { GridSort } from "@funstack/ui/grid";
import { sleep } from "./fake-api.js";

interface Release {
  readonly version: string;
  readonly date: string;
  readonly downloads: number;
}

const RELEASES: readonly Release[] = [
  { version: "1.4.0", date: "2026-11-02", downloads: 18_250 },
  { version: "1.3.2", date: "2026-09-14", downloads: 40_810 },
  { version: "1.3.1", date: "2026-08-30", downloads: 9_120 },
  { version: "1.3.0", date: "2026-08-01", downloads: 27_400 },
  { version: "1.2.0", date: "2026-05-19", downloads: 61_030 },
  { version: "1.1.0", date: "2026-02-07", downloads: 33_700 },
];

// A pretend server that sorts: each order takes a moment the first time. One cached promise per
// sort, read with `use()`.
const pages = new Map<string, Promise<readonly Release[]>>();
function fetchReleases(sort: GridSort | null): Promise<readonly Release[]> {
  const key = sort === null ? "" : `${sort.column}:${sort.direction}`;
  let page = pages.get(key);
  if (page === undefined) {
    page = sleep(sort === null ? 0 : 700).then(() => {
      if (sort === null) return RELEASES;
      const sorted = [...RELEASES].sort((a, b) =>
        sort.column === "downloads" ? a.downloads - b.downloads : a.date.localeCompare(b.date),
      );
      return sort.direction === "descending" ? sorted.reverse() : sorted;
    });
    pages.set(key, page);
  }
  return page;
}

function Rows({ sort }: { sort: GridSort | null }) {
  // A keyed <ViewTransition> per row: the reorder animates when the sorted rows commit.
  return use(fetchReleases(sort)).map((r) => (
    <ViewTransition key={r.version} name={`release-${r.version.replaceAll(".", "-")}`}>
      <Grid.Row value={r.version}>
        <Grid.RowHeader>{r.version}</Grid.RowHeader>
        <Grid.Cell>{r.date}</Grid.Cell>
        <Grid.Cell className="demo-grid-number">{r.downloads.toLocaleString("en")}</Grid.Cell>
      </Grid.Row>
    </ViewTransition>
  ));
}

function SortButton({ children }: { children: string }) {
  return (
    <Grid.SortTrigger className="demo-grid-sort">
      {({ sort, pending }) => (
        <>
          {children}
          <span aria-hidden className="demo-grid-arrow">
            {sort === "ascending" ? "▲" : sort === "descending" ? "▼" : "↕"}
          </span>
          {pending && <span className="demo-spinner" aria-hidden />}
        </>
      )}
    </Grid.SortTrigger>
  );
}

// A static table (no grid role, every link and button its own Tab stop) whose sort lives on the
// server. The press shows the new direction at once; the rows keep the old order under the
// Table's data-pending until the sorted page arrives. The rows load from the deferred sort, so the
// old ones stay on screen also while another action in the app is pending.
export function GridSortable() {
  const [sort, setSort] = useState<GridSort | null>(null);
  const shown = useDeferredValue(sort);
  return (
    <Grid.Root
      sort={sort}
      sortChangeAction={(next) => setSort(next)}
      announceSort={(s, label) => (s === null ? null : `Sorted by ${label}, ${s.direction}`)}
    >
      <div className="demo-grid-scroller">
        <Grid.Table className="demo-grid">
          <Grid.Caption className="demo-grid-caption">Releases</Grid.Caption>
          <Grid.Head>
            <Grid.Row>
              <Grid.ColumnHeader>Version</Grid.ColumnHeader>
              <Grid.ColumnHeader column="date">
                <SortButton>Date</SortButton>
              </Grid.ColumnHeader>
              <Grid.ColumnHeader column="downloads">
                <SortButton>Downloads</SortButton>
              </Grid.ColumnHeader>
            </Grid.Row>
          </Grid.Head>
          <Grid.Body data-stale={shown !== sort ? "" : undefined}>
            <Suspense fallback={<Grid.Status colSpan={3}>Loading…</Grid.Status>}>
              <Rows sort={shown} />
            </Suspense>
          </Grid.Body>
        </Grid.Table>
      </div>
    </Grid.Root>
  );
}
