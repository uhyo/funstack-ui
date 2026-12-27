// Grid as seen by the value-action suite (value-action-suite.tsx): its sort and both selection
// modes.
//
// Sort: columns Name and Joined (`firstDirection="descending"`), from no sort; the gestures press
// Name (ascending), Name (descending) and Joined (descending). A trigger's `data-sort` is
// optimistic; the ColumnHeaders' `aria-sort` follows the shown (deferred committed) sort.
//
// Single: rows Ham, Olive, Corn and Kale, starting from "ham"; the gestures click Olive, Corn and
// Kale. Multiple: Ham, Olive and Corn from ["ham"]; the gestures toggle Olive, Ham and Corn.
//
// The Table carries `data-pending` while any action runs, a Row while its own selection changes,
// a SortTrigger while its column's shown sort and requested sort differ.
import { screen } from "@testing-library/react";
import { expect } from "vitest";
import { Grid } from "../../grid/index.js";
import type {
  GridMultipleValueChangeDetails,
  GridSort,
  GridSortChangeDetails,
  GridValueChangeDetails,
} from "../../grid/index.js";
import type { ValueActionDriver } from "../value-action-suite.js";
import { definedProps } from "../value-action-suite.js";

const row = (v: string) => screen.getByTestId(`row-${v}`);
const table = () => screen.getByTestId("table");
const trigger = (c: string) => screen.getByTestId(`sort-${c}`);
const header = (c: string) => screen.getByTestId(`col-${c}`);

const COLUMNS = ["name", "joined"] as const;
const formatSort = (s: GridSort | null) => (s === null ? "" : `${s.column}:${s.direction}`);

const SORT_VALUES: readonly [GridSort | null, GridSort | null, GridSort | null, GridSort | null] = [
  null,
  { column: "name", direction: "ascending" },
  { column: "name", direction: "descending" },
  { column: "joined", direction: "descending" },
];
const SORT_PRESSES = ["name", "name", "joined"] as const;

export const gridSortDriver: ValueActionDriver<GridSort | null, GridSortChangeDetails> = {
  name: "Grid.Root",
  label: "Grid.Root sort",
  render: ({ value, defaultValue, changeAction, extra }) => (
    <Grid.Root
      {...definedProps({ sort: value, defaultSort: defaultValue, sortChangeAction: changeAction })}
      {...extra}
    >
      <Grid.Table aria-label="Members" data-testid="table">
        <Grid.Head>
          <Grid.Row>
            <Grid.ColumnHeader column="name" data-testid="col-name">
              <Grid.SortTrigger data-testid="sort-name">Name</Grid.SortTrigger>
            </Grid.ColumnHeader>
            <Grid.ColumnHeader column="joined" data-testid="col-joined">
              <Grid.SortTrigger data-testid="sort-joined" firstDirection="descending">
                Joined
              </Grid.SortTrigger>
            </Grid.ColumnHeader>
          </Grid.Row>
        </Grid.Head>
        <Grid.Body>
          <Grid.Row value="a">
            <Grid.Cell>Ann</Grid.Cell>
            <Grid.Cell>2020</Grid.Cell>
          </Grid.Row>
        </Grid.Body>
      </Grid.Table>
    </Grid.Root>
  ),
  values: SORT_VALUES,
  gesture: (user, i) => user.click(trigger(SORT_PRESSES[i]!)),
  eventType: () => "click",
  detailsFields: (i) =>
    [
      { reason: "activate", column: "name", previous: null },
      { reason: "activate", column: "name", previous: { column: "name", direction: "ascending" } },
      {
        reason: "activate",
        column: "joined",
        previous: { column: "name", direction: "descending" },
      },
    ][i]!,
  expectShown: (v) => {
    for (const c of COLUMNS) {
      if (v !== null && v.column === c)
        expect(trigger(c)).toHaveAttribute("data-sort", v.direction);
      else expect(trigger(c)).not.toHaveAttribute("data-sort");
    }
  },
  expectCommitted: (v) => {
    for (const c of COLUMNS) {
      expect(header(c)).toHaveAttribute(
        "aria-sort",
        v !== null && v.column === c ? v.direction : "none",
      );
    }
  },
  readShown: () =>
    COLUMNS.map((c) => {
      const d = trigger(c).getAttribute("data-sort");
      return d === null ? "" : `${c}:${d}`;
    }).join(""),
  shown: formatSort,
  readCommitted: () =>
    COLUMNS.map((c) => {
      const d = header(c).getAttribute("aria-sort");
      return d === null || d === "none" ? "" : `${c}:${d}`;
    }).join(""),
  committedShown: formatSort,
  pendingOn: (i) => [table(), trigger(SORT_PRESSES[i]!)],
  pendingOff: (i) => [trigger(SORT_PRESSES[i] === "name" ? "joined" : "name")],
  queryControl: () => screen.queryByTestId("table"),
  transitionProp: false,
  props: { value: "sort", defaultValue: "defaultSort" },
  format: formatSort,
  transitionTypes: [
    ["fsui-grid", "fsui-grid-sort", "fsui-grid-sort-ascending"],
    ["fsui-grid", "fsui-grid-sort", "fsui-grid-sort-descending"],
    ["fsui-grid", "fsui-grid-sort", "fsui-grid-sort-descending"],
  ],
};

/** The added and removed values from `from` to `to`. */
const diff = (from: readonly string[], to: readonly string[]) => ({
  added: to.filter((x) => !from.includes(x)),
  removed: from.filter((x) => !to.includes(x)),
});

const patchCommit = (
  prev: string[],
  _next: string[],
  details: { readonly added: readonly string[]; readonly removed: readonly string[] },
) => [
  ...prev.filter((v) => !details.removed.includes(v)),
  ...details.added.filter((v) => !prev.includes(v)),
];

const selectedOf = (items: readonly string[]) =>
  items.filter((v) => row(v).getAttribute("aria-selected") === "true");

function rows(items: readonly string[]) {
  return (
    <Grid.Table aria-label="Toppings" data-testid="table">
      <Grid.Body>
        {items.map((v) => (
          <Grid.Row key={v} value={v} data-testid={`row-${v}`}>
            <Grid.Cell>{v}</Grid.Cell>
          </Grid.Row>
        ))}
      </Grid.Body>
    </Grid.Table>
  );
}

const SINGLE_ITEMS = ["ham", "olive", "corn", "kale"] as const;

export const gridSingleDriver: ValueActionDriver<string | null, GridValueChangeDetails> = {
  name: "Grid.Root",
  label: 'Grid.Root selectionMode="single"',
  render: ({ value, defaultValue, changeAction, extra }) => (
    <Grid.Root
      selectionMode="single"
      {...definedProps({ value, defaultValue, valueChangeAction: changeAction })}
      {...extra}
    >
      {rows(SINGLE_ITEMS)}
    </Grid.Root>
  ),
  values: ["ham", "olive", "corn", "kale"],
  gesture: (user, i) => user.click(row(["olive", "corn", "kale"][i]!)),
  eventType: () => "click",
  detailsFields: () => ({ reason: "activate" }),
  expectShown: (v) => {
    expect(selectedOf(SINGLE_ITEMS)).toEqual(v === null ? [] : [v]);
  },
  readShown: () => selectedOf(SINGLE_ITEMS).join(","),
  shown: (v) => v ?? "",
  pendingOn: (i) => [table(), row("ham"), row(["olive", "corn", "kale"][i]!)],
  pendingOff: (i) =>
    SINGLE_ITEMS.filter((v) => v !== "ham" && v !== ["olive", "corn", "kale"][i]).map(row),
  queryControl: () => screen.queryByTestId("table"),
  transitionProp: false,
  props: { value: "value", defaultValue: "defaultValue" },
  transitionTypes: [
    ["fsui-grid", "fsui-grid-select"],
    ["fsui-grid", "fsui-grid-select"],
    ["fsui-grid", "fsui-grid-select"],
  ],
};

const MULTI_ITEMS = ["ham", "olive", "corn"] as const;
const MULTI_VALUES: readonly [string[], string[], string[], string[]] = [
  ["ham"],
  ["ham", "olive"],
  ["olive"],
  ["olive", "corn"],
];

export const gridMultipleDriver: ValueActionDriver<string[], GridMultipleValueChangeDetails> = {
  name: "Grid.Root",
  label: 'Grid.Root selectionMode="multiple"',
  render: ({ value, defaultValue, changeAction, extra }) => (
    <Grid.Root
      selectionMode="multiple"
      {...definedProps({ value, defaultValue, valueChangeAction: changeAction })}
      {...extra}
    >
      {rows(MULTI_ITEMS)}
    </Grid.Root>
  ),
  values: MULTI_VALUES,
  gesture: (user, i) => user.click(row(["olive", "ham", "corn"][i]!)),
  eventType: () => "click",
  detailsFields: (i) =>
    [
      { reason: "activate", added: ["olive"], removed: [] },
      { reason: "activate", added: [], removed: ["ham"] },
      { reason: "activate", added: ["corn"], removed: [] },
    ][i]!,
  expectShown: (v) => {
    expect(selectedOf(MULTI_ITEMS)).toEqual(MULTI_ITEMS.filter((x) => v.includes(x)));
  },
  readShown: () => selectedOf(MULTI_ITEMS).join(","),
  shown: (v) => MULTI_ITEMS.filter((x) => v.includes(x)).join(","),
  pendingOn: (i) => {
    const { added, removed } = diff(MULTI_VALUES[0], MULTI_VALUES[i + 1]!);
    return [table(), ...[...added, ...removed].map(row)];
  },
  pendingOff: (i) => {
    const { added, removed } = diff(MULTI_VALUES[0], MULTI_VALUES[i + 1]!);
    return MULTI_ITEMS.filter((x) => !added.includes(x) && !removed.includes(x)).map(row);
  },
  queryControl: () => screen.queryByTestId("table"),
  transitionProp: false,
  props: { value: "value", defaultValue: "defaultValue" },
  commit: patchCommit,
  orderIndependentCommit: true,
  withoutFirstGesture: [],
  format: (v) => [...v].sort().join(","),
  transitionTypes: [
    ["fsui-grid", "fsui-grid-select"],
    ["fsui-grid", "fsui-grid-deselect"],
    ["fsui-grid", "fsui-grid-select"],
  ],
};
