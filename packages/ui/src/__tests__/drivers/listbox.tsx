// Listbox as seen by the value-action suite (value-action-suite.tsx), in both modes.
//
// Single: Ham, Olive, Corn and Kale, starting from "ham"; the gestures click Olive, Corn and Kale
// (a pick selects; picking the selected option would dispatch nothing).
//
// Multiple: Ham, Olive and Corn, starting from ["ham"]; the gestures click Olive (added:
// appended, pick order), Ham (a click toggles: removed) and Corn. The "update on success" parent
// patches its value with `details.added` / `removed`.
//
// Options' `aria-selected` and the hidden inputs are optimistic; the List carries `data-pending`
// while any action runs, an Option while its own selection is changing.
import { screen } from "@testing-library/react";
import { expect } from "vitest";
import { Listbox } from "../../listbox/index.js";
import type {
  ListboxMultipleValueChangeDetails,
  ListboxValueChangeDetails,
} from "../../listbox/index.js";
import type { ValueActionDriver } from "../value-action-suite.js";
import { definedProps } from "../value-action-suite.js";

const option = (v: string) => screen.getByTestId(`opt-${v}`);
const list = () => screen.getByTestId("list");
const hiddenValues = () =>
  [...document.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="t"]')].map(
    (el) => el.value,
  );

const SINGLE_ITEMS = [
  ["ham", "Ham"],
  ["olive", "Olive"],
  ["corn", "Corn"],
  ["kale", "Kale"],
] as const;

const selectedOf = (items: readonly (readonly [string, string])[]) =>
  items.map(([v]) => v).filter((v) => option(v).getAttribute("aria-selected") === "true");

export const listboxSingleDriver: ValueActionDriver<string | null, ListboxValueChangeDetails> = {
  name: "Listbox.Root",
  label: "Listbox.Root (single)",
  render: ({ value, defaultValue, changeAction, extra }) => (
    <Listbox.Root
      name="t"
      {...definedProps({ value, defaultValue, valueChangeAction: changeAction })}
      {...extra}
    >
      <Listbox.Label>Topping</Listbox.Label>
      <Listbox.List data-testid="list">
        {SINGLE_ITEMS.map(([v, name]) => (
          <Listbox.Option key={v} value={v} data-testid={`opt-${v}`}>
            {name}
          </Listbox.Option>
        ))}
      </Listbox.List>
    </Listbox.Root>
  ),
  values: ["ham", "olive", "corn", "kale"],
  gesture: (user, i) => user.click(option(["olive", "corn", "kale"][i]!)),
  eventType: () => "click",
  detailsFields: () => ({ reason: "activate", valid: true }),
  expectShown: (v) => {
    expect(selectedOf(SINGLE_ITEMS)).toEqual(v === null ? [] : [v]);
    expect(hiddenValues()).toEqual(v === null ? [] : [v]);
  },
  readShown: () => selectedOf(SINGLE_ITEMS).join(","),
  shown: (v) => v ?? "",
  // The List while any action runs; the options whose optimistic and committed selection differ.
  pendingOn: (i) => [list(), option("ham"), option(["olive", "corn", "kale"][i]!)],
  pendingOff: (i) =>
    SINGLE_ITEMS.map(([v]) => v)
      .filter((v) => v !== "ham" && v !== ["olive", "corn", "kale"][i])
      .map(option),
  queryControl: () => screen.queryByTestId("list"),
  transitionProp: false,
  props: { value: "value", defaultValue: "defaultValue" },
  transitionTypes: [
    ["fsui-listbox", "fsui-listbox-select"],
    ["fsui-listbox", "fsui-listbox-select"],
    ["fsui-listbox", "fsui-listbox-select"],
  ],
};

const MULTI_ITEMS = [
  ["ham", "Ham"],
  ["olive", "Olive"],
  ["corn", "Corn"],
] as const;

/** The added and removed values from `from` to `to`. */
const diff = (from: readonly string[], to: readonly string[]) => ({
  added: to.filter((x) => !from.includes(x)),
  removed: from.filter((x) => !to.includes(x)),
});

export const listboxMultipleDriver: ValueActionDriver<string[], ListboxMultipleValueChangeDetails> =
  {
    name: "Listbox.Root",
    label: 'Listbox.Root selectionMode="multiple"',
    render: ({ value, defaultValue, changeAction, extra }) => (
      <Listbox.Root
        selectionMode="multiple"
        name="t"
        {...definedProps({ value, defaultValue, valueChangeAction: changeAction })}
        {...extra}
      >
        <Listbox.Label>Toppings</Listbox.Label>
        <Listbox.List data-testid="list">
          {MULTI_ITEMS.map(([v, name]) => (
            <Listbox.Option key={v} value={v} data-testid={`opt-${v}`}>
              {name}
            </Listbox.Option>
          ))}
        </Listbox.List>
      </Listbox.Root>
    ),
    values: [["ham"], ["ham", "olive"], ["olive"], ["olive", "corn"]],
    gesture: (user, i) => user.click(option(["olive", "ham", "corn"][i]!)),
    eventType: () => "click",
    detailsFields: (i) =>
      [
        { reason: "activate", added: ["olive"], removed: [], valid: true },
        { reason: "activate", added: [], removed: ["ham"], valid: true },
        { reason: "activate", added: ["corn"], removed: [], valid: true },
      ][i]!,
    expectShown: (v) => {
      expect(selectedOf(MULTI_ITEMS)).toEqual(
        MULTI_ITEMS.map(([x]) => x).filter((x) => v.includes(x)),
      );
      expect(hiddenValues()).toEqual(v);
    },
    readShown: () => hiddenValues().join(","),
    shown: (v) => v.join(","),
    pendingOn: (i) => {
      const { values } = listboxMultipleDriver;
      const { added, removed } = diff(values[0], values[i + 1]!);
      return [list(), ...[...added, ...removed].map(option)];
    },
    pendingOff: (i) => {
      const { values } = listboxMultipleDriver;
      const { added, removed } = diff(values[0], values[i + 1]!);
      return MULTI_ITEMS.map(([x]) => x)
        .filter((x) => !added.includes(x) && !removed.includes(x))
        .map(option);
    },
    queryControl: () => screen.queryByTestId("list"),
    transitionProp: false,
    props: { value: "value", defaultValue: "defaultValue" },
    commit: (prev, _next, details) => [
      ...prev.filter((v) => !details.removed.includes(v)),
      ...details.added.filter((v) => !prev.includes(v)),
    ],
    orderIndependentCommit: true,
    withoutFirstGesture: [],
    format: (v) => [...v].sort().join(","),
    transitionTypes: [
      ["fsui-listbox", "fsui-listbox-select"],
      ["fsui-listbox", "fsui-listbox-deselect"],
      ["fsui-listbox", "fsui-listbox-select"],
    ],
  };
