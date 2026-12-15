// Tree as seen by the value-action suite (value-action-suite.tsx): its open set and both
// selection modes.
//
// Open: branches a, b and c, each with one child; the gestures press the Indicators of a (open),
// b (open) and a (close). Rows' `data-open` is optimistic; `aria-expanded` and the Groups follow
// the shown (deferred committed) set. The "update on success" parent patches with
// `details.added` / `removed`.
//
// Single: leaves Ham, Olive, Corn and Kale, starting from "ham"; the gestures click Olive, Corn
// and Kale. Multiple: Ham, Olive and Corn from ["ham"]; the gestures toggle Olive, Ham and Corn.
//
// The List carries `data-pending` while any action runs, a Row while its own state changes.
import { screen } from "@testing-library/react";
import { expect } from "vitest";
import { Tree } from "../../tree/index.js";
import type {
  TreeMultipleValueChangeDetails,
  TreeOpenChangeDetails,
  TreeValueChangeDetails,
} from "../../tree/index.js";
import type { ValueActionDriver } from "../value-action-suite.js";
import { definedProps } from "../value-action-suite.js";

const row = (v: string) => screen.getByTestId(`row-${v}`);
const indicator = (v: string) => screen.getByTestId(`ind-${v}`);
const list = () => screen.getByTestId("list");
const group = (v: string) => screen.queryByTestId(`group-${v}`);

const BRANCHES = ["a", "b", "c"] as const;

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

const OPEN_VALUES: readonly [string[], string[], string[], string[]] = [
  [],
  ["a"],
  ["a", "b"],
  ["b"],
];
const OPEN_PRESSES = ["a", "b", "a"] as const;

export const treeOpenDriver: ValueActionDriver<string[], TreeOpenChangeDetails> = {
  name: "Tree.Root",
  label: "Tree.Root open",
  render: ({ value, defaultValue, changeAction, extra }) => (
    <Tree.Root
      {...definedProps({ open: value, defaultOpen: defaultValue, openChangeAction: changeAction })}
      {...extra}
    >
      <Tree.Label>Files</Tree.Label>
      <Tree.List data-testid="list">
        {BRANCHES.map((v) => (
          <Tree.Item key={v} value={v} branch>
            <Tree.Row data-testid={`row-${v}`}>
              <Tree.Indicator data-testid={`ind-${v}`} />
              {v.toUpperCase()}
            </Tree.Row>
            <Tree.Group data-testid={`group-${v}`}>
              <Tree.Item value={`${v}/1`}>
                <Tree.Row>{`${v}1`}</Tree.Row>
              </Tree.Item>
            </Tree.Group>
          </Tree.Item>
        ))}
      </Tree.List>
    </Tree.Root>
  ),
  values: OPEN_VALUES,
  withoutFirstGesture: ["b"],
  gesture: (user, i) => user.click(indicator(OPEN_PRESSES[i]!)),
  eventType: () => "click",
  detailsFields: (i) =>
    i === 2
      ? { reason: "activate", added: [], removed: ["a"] }
      : { reason: "activate", added: [OPEN_PRESSES[i]], removed: [] },
  expectShown: (v) => {
    for (const x of BRANCHES) {
      if (v.includes(x)) expect(row(x)).toHaveAttribute("data-open", "");
      else expect(row(x)).not.toHaveAttribute("data-open");
    }
  },
  expectCommitted: (v) => {
    for (const x of BRANCHES) {
      expect(row(x)).toHaveAttribute("aria-expanded", String(v.includes(x)));
      expect(group(x) !== null).toBe(v.includes(x));
    }
  },
  readShown: () => BRANCHES.filter((x) => row(x).hasAttribute("data-open")).join(","),
  shown: (v) => BRANCHES.filter((x) => v.includes(x)).join(","),
  readCommitted: () =>
    BRANCHES.filter((x) => row(x).getAttribute("aria-expanded") === "true").join(","),
  committedShown: (v) => BRANCHES.filter((x) => v.includes(x)).join(","),
  pendingOn: (i) => {
    const { added, removed } = diff(OPEN_VALUES[0], OPEN_VALUES[i + 1]!);
    return [list(), ...[...added, ...removed].map(row)];
  },
  pendingOff: (i) => {
    const { added, removed } = diff(OPEN_VALUES[0], OPEN_VALUES[i + 1]!);
    return BRANCHES.filter((x) => !added.includes(x) && !removed.includes(x)).map(row);
  },
  queryControl: () => screen.queryByTestId("list"),
  transitionProp: false,
  props: { value: "open", defaultValue: "defaultOpen" },
  commit: patchCommit,
  orderIndependentCommit: true,
  format: (v) => [...v].sort().join(","),
  transitionTypes: [
    ["fsui-tree", "fsui-tree-open"],
    ["fsui-tree", "fsui-tree-open"],
    ["fsui-tree", "fsui-tree-close"],
  ],
};

const SINGLE_ITEMS = ["ham", "olive", "corn", "kale"] as const;
const selectedOf = (items: readonly string[]) =>
  items.filter((v) => row(v).getAttribute("aria-selected") === "true");

export const treeSingleDriver: ValueActionDriver<string | null, TreeValueChangeDetails> = {
  name: "Tree.Root",
  label: 'Tree.Root selectionMode="single"',
  render: ({ value, defaultValue, changeAction, extra }) => (
    <Tree.Root
      selectionMode="single"
      {...definedProps({ value, defaultValue, valueChangeAction: changeAction })}
      {...extra}
    >
      <Tree.Label>Toppings</Tree.Label>
      <Tree.List data-testid="list">
        {SINGLE_ITEMS.map((v) => (
          <Tree.Item key={v} value={v}>
            <Tree.Row data-testid={`row-${v}`}>{v}</Tree.Row>
          </Tree.Item>
        ))}
      </Tree.List>
    </Tree.Root>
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
  pendingOn: (i) => [list(), row("ham"), row(["olive", "corn", "kale"][i]!)],
  pendingOff: (i) =>
    SINGLE_ITEMS.filter((v) => v !== "ham" && v !== ["olive", "corn", "kale"][i]).map(row),
  queryControl: () => screen.queryByTestId("list"),
  transitionProp: false,
  props: { value: "value", defaultValue: "defaultValue" },
  transitionTypes: [
    ["fsui-tree", "fsui-tree-select"],
    ["fsui-tree", "fsui-tree-select"],
    ["fsui-tree", "fsui-tree-select"],
  ],
};

const MULTI_ITEMS = ["ham", "olive", "corn"] as const;
const MULTI_VALUES: readonly [string[], string[], string[], string[]] = [
  ["ham"],
  ["ham", "olive"],
  ["olive"],
  ["olive", "corn"],
];

export const treeMultipleDriver: ValueActionDriver<string[], TreeMultipleValueChangeDetails> = {
  name: "Tree.Root",
  label: 'Tree.Root selectionMode="multiple"',
  render: ({ value, defaultValue, changeAction, extra }) => (
    <Tree.Root
      selectionMode="multiple"
      {...definedProps({ value, defaultValue, valueChangeAction: changeAction })}
      {...extra}
    >
      <Tree.Label>Toppings</Tree.Label>
      <Tree.List data-testid="list">
        {MULTI_ITEMS.map((v) => (
          <Tree.Item key={v} value={v}>
            <Tree.Row data-testid={`row-${v}`}>{v}</Tree.Row>
          </Tree.Item>
        ))}
      </Tree.List>
    </Tree.Root>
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
    return [list(), ...[...added, ...removed].map(row)];
  },
  pendingOff: (i) => {
    const { added, removed } = diff(MULTI_VALUES[0], MULTI_VALUES[i + 1]!);
    return MULTI_ITEMS.filter((x) => !added.includes(x) && !removed.includes(x)).map(row);
  },
  queryControl: () => screen.queryByTestId("list"),
  transitionProp: false,
  props: { value: "value", defaultValue: "defaultValue" },
  commit: patchCommit,
  orderIndependentCommit: true,
  withoutFirstGesture: [],
  format: (v) => [...v].sort().join(","),
  transitionTypes: [
    ["fsui-tree", "fsui-tree-select"],
    ["fsui-tree", "fsui-tree-deselect"],
    ["fsui-tree", "fsui-tree-select"],
  ],
};
