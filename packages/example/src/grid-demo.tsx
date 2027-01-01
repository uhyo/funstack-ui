import { Suspense, ViewTransition, startTransition, use, useId, useState } from "react";
import { Grid } from "@funstack/ui/grid";
import type { GridSort } from "@funstack/ui/grid";
import { DemoActionErrors } from "./shared/DemoActionErrors.js";
import { fakeSave, sleep } from "./shared/fake-backend.js";
import { Demo } from "./shared/Demo.js";
import "./grid-demo.css";

interface Member {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly joined: string;
}

const MEMBERS: readonly Member[] = [
  { id: "ada", name: "Ada Lovelace", role: "Owner", joined: "2021-03-02" },
  { id: "alan", name: "Alan Turing", role: "Admin", joined: "2022-07-19" },
  { id: "grace", name: "Grace Hopper", role: "Member", joined: "2020-11-30" },
  { id: "edsger", name: "Edsger Dijkstra", role: "Member", joined: "2023-01-08" },
  { id: "barbara", name: "Barbara Liskov", role: "Admin", joined: "2019-05-21" },
  { id: "ken", name: "Ken Thompson", role: "Member", joined: "2024-02-14" },
];

const COLUMNS = { name: "Name", role: "Role", joined: "Joined" } as const;
type Column = keyof typeof COLUMNS;

// One cached promise per sort: the "server" answers after a delay the first time.
const pages = new Map<string, Promise<readonly Member[]>>();
function fetchMembers(sort: GridSort | null): Promise<readonly Member[]> {
  const key = sort === null ? "" : `${sort.column}:${sort.direction}`;
  let p = pages.get(key);
  if (p === undefined) {
    p = sleep(sort === null ? 0 : 700).then(() => {
      if (sort === null) return MEMBERS;
      const column = sort.column as Column;
      const sorted = [...MEMBERS].sort((a, b) => a[column].localeCompare(b[column]));
      return sort.direction === "descending" ? sorted.reverse() : sorted;
    });
    pages.set(key, p);
  }
  return p;
}

function Rows({ sort, select }: { sort: GridSort | null; select: boolean }) {
  // Two Grids on the page show the same members, and a name must be unique in the document.
  const grid = useId();
  return use(fetchMembers(sort)).map((m) => (
    <ViewTransition key={m.id} name={`gd-row-${grid}-${m.id}`}>
      <Grid.Row value={m.id} className="gd-row" disabled={m.role === "Owner"}>
        {select && (
          <Grid.Cell className="gd-check">
            <Grid.SelectRow aria-label={`Select ${m.name}`} />
          </Grid.Cell>
        )}
        <Grid.RowHeader>
          <a href={`#member-${m.id}`}>{m.name}</a>
        </Grid.RowHeader>
        <Grid.Cell>{m.role}</Grid.Cell>
        <Grid.Cell>{m.joined}</Grid.Cell>
      </Grid.Row>
    </ViewTransition>
  ));
}

function Header({ select }: { select: boolean }) {
  return (
    <Grid.Head>
      <Grid.Row>
        {select && (
          <Grid.ColumnHeader className="gd-check">
            <Grid.SelectAll aria-label="Select all members" />
          </Grid.ColumnHeader>
        )}
        {(Object.keys(COLUMNS) as Column[]).map((column) => (
          <Grid.ColumnHeader key={column} column={column}>
            <Grid.SortTrigger className="gd-sort">
              {({ sort, pending }) => (
                <>
                  {COLUMNS[column]}
                  <span aria-hidden="true">
                    {sort === "ascending" ? " ▲" : sort === "descending" ? " ▼" : " ↕"}
                  </span>
                  {pending && <span className="gd-pending"> …</span>}
                </>
              )}
            </Grid.SortTrigger>
          </Grid.ColumnHeader>
        ))}
      </Grid.Row>
    </Grid.Head>
  );
}

/** A static table: sorting on a slow "server", rows reorder inside a view transition. */
function Sortable() {
  const [sort, setSort] = useState<GridSort | null>(null);
  return (
    <section>
      <h3>Static table, async sort</h3>
      <Grid.Root
        sort={sort}
        sortChangeAction={(next) => {
          // No await: the state update is in the action's transition, so the rows suspend on
          // the new page and the old ones stay under data-pending.
          setSort(next);
        }}
      >
        <div className="gd-scroller">
          <Grid.Table className="gd-table">
            <Grid.Caption>Members</Grid.Caption>
            <Header select={false} />
            <Grid.Body>
              <Suspense fallback={<Grid.Status colSpan={3}>Loading…</Grid.Status>}>
                <Rows sort={sort} select={false} />
              </Suspense>
            </Grid.Body>
          </Grid.Table>
        </div>
      </Grid.Root>
    </section>
  );
}

/** An interactive grid: multiple selection with slow saves that may fail, and a form. */
function Selectable() {
  const [sort, setSort] = useState<GridSort | null>(null);
  const [fail, setFail] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState<string[] | null>(null);
  const note = (line: string) => setLog((prev) => [line, ...prev].slice(0, 6));
  return (
    <section>
      <h3>Interactive grid, multiple selection</h3>
      <DemoActionErrors>
        <form
          action={(data) => {
            setSubmitted(data.getAll("members").map(String));
          }}
        >
          <Grid.Root
            selectionMode="multiple"
            name="members"
            disabled={disabled}
            sort={sort}
            sortChangeAction={async (next) => {
              await sleep(200);
              startTransition(() => setSort(next));
            }}
            valueChangeAction={async (_next, { added, removed }) => {
              note(`select +${added.join(",")} -${removed.join(",")}`);
              await fakeSave("grid value", { added, removed }, { fail });
            }}
            announceSort={(s, label) => (s === null ? null : `Sorted by ${label}, ${s.direction}`)}
          >
            {({ value, pending }) => (
              <>
                <div className="gd-scroller">
                  <Grid.Table aria-label="Team members" className="gd-table">
                    <Header select />
                    <Grid.Body>
                      <Suspense fallback={<Grid.Status colSpan={4}>Loading…</Grid.Status>}>
                        <Rows sort={sort} select />
                      </Suspense>
                    </Grid.Body>
                  </Grid.Table>
                </div>
                <p>
                  Selected: <code>{JSON.stringify(value)}</code>
                  {pending && " (saving…)"}
                </p>
              </>
            )}
          </Grid.Root>
          <button type="submit">Submit</button> <button type="reset">Reset</button>
          {submitted !== null && (
            <p>
              Submitted: <code>{JSON.stringify(submitted)}</code>
            </p>
          )}
        </form>
      </DemoActionErrors>
      <p>
        <label>
          <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Make
          saves fail
        </label>{" "}
        <label>
          <input
            type="checkbox"
            checked={disabled}
            onChange={(e) => setDisabled(e.target.checked)}
          />{" "}
          Disabled
        </label>
      </p>
      <ul className="gd-log">
        {log.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

export function GridDemo() {
  return (
    <Demo title="Grid" className="gd-demo">
      <Sortable />
      <Selectable />
    </Demo>
  );
}
