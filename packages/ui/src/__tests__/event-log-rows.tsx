// The states of conventions 16.5 beyond the overlays' `open`, one row per `component` + `state`
// (and per mode where the value's shape differs): how to render it, one user change, and the
// entry that change logs. Used by event-log/event-log-states.test.tsx (every row's behaviour) and
// event-log/event-log-inventory.test.ts (a state owner without a row fails).
import { act, fireEvent, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { Accordion } from "../accordion/index.js";
import { Calendar } from "../calendar/index.js";
import { DateField } from "../date-field/index.js";
import { DatePicker } from "../date-picker/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Checkbox } from "../checkbox/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Combobox } from "../combobox/index.js";
import type { EventLogEntry } from "../event-log/index.js";
import { Grid } from "../grid/index.js";
import { Listbox } from "../listbox/index.js";
import { Menu } from "../menu/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NumberField } from "../number-field/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { Slider } from "../slider/index.js";
import { Switch } from "../switch/index.js";
import { Tabs } from "../tabs/index.js";
import { TextField } from "../text-field/index.js";
import { ToggleGroup } from "../toggle-group/index.js";
import { Toggle } from "../toggle/index.js";
import { Tree } from "../tree/index.js";
import { flushTasks } from "./helpers.js";
import { hasTemporal } from "./temporal.js";
import type { setupUser } from "./helpers.js";

type User = ReturnType<typeof setupUser>;
// The table passes a prop set to components of different types.
// oxlint-disable-next-line typescript/no-explicit-any
export type Props = any;
type Values = Pick<EventLogEntry, "value" | "added" | "removed">;

export interface StateRow {
  readonly label: string;
  readonly component: string;
  /** Not rendered where the runtime has no `Temporal` (Node 24). */
  readonly needsTemporal?: boolean;
  readonly state: string;
  /** The action prop that `kind` + `component` + `state` names (16.2 item 3). */
  readonly action: string;
  /** Uncontrolled: `defaultX`. */
  readonly initial: Record<string, unknown>;
  /** Controlled at the same value. */
  readonly controlled: Record<string, unknown>;
  readonly render: (props: Props) => ReactNode;
  /** Makes the control reachable (opens its popup); its own entries are another state's. */
  readonly open?: (user: User) => Promise<void>;
  /** The one user change. */
  readonly change: (user: User) => Promise<void>;
  /** The change is on screen (the optimistic or the written value). */
  readonly shown: () => boolean;
  /** What the change's entry carries, exactly. */
  readonly entry: Values;
  /** A form control: what the entry of the form reset back to the initial value carries. */
  readonly reset?: Values;
}

const has = (el: Element | null, name: string) => el !== null && el.hasAttribute(name);
const attr = (el: Element | null, name: string) => el?.getAttribute(name) === "true";
const q = (id: string) => screen.queryByTestId(id);
const click = (id: string) => (user: User) => user.click(screen.getByTestId(id));

const accordion = (props: Props) => (
  <Accordion.Root {...props}>
    {["a", "b"].map((v) => (
      <Accordion.Item key={v} value={v}>
        <Accordion.Trigger data-testid={v}>{v}</Accordion.Trigger>
        <Accordion.Panel>Panel {v}</Accordion.Panel>
      </Accordion.Item>
    ))}
  </Accordion.Root>
);
const toggleGroup = (props: Props) => (
  <ToggleGroup.Root aria-label="Format" {...props}>
    <ToggleGroup.Item value="a">A</ToggleGroup.Item>
    <ToggleGroup.Item value="b" data-testid="b">
      B
    </ToggleGroup.Item>
  </ToggleGroup.Root>
);
const listbox = (props: Props) => (
  <Listbox.Root name="size" {...props}>
    <Listbox.List aria-label="Size">
      <Listbox.Option value="a">A</Listbox.Option>
      <Listbox.Option value="b" data-testid="b">
        B
      </Listbox.Option>
    </Listbox.List>
  </Listbox.Root>
);
const tree = (props: Props) => (
  <Tree.Root {...props}>
    <Tree.List aria-label="Files">
      <Tree.Item value="a">
        <Tree.Row>A</Tree.Row>
      </Tree.Item>
      <Tree.Item value="b">
        <Tree.Row data-testid="b">B</Tree.Row>
      </Tree.Item>
    </Tree.List>
  </Tree.Root>
);
const grid = (props: Props) => (
  <Grid.Root name="rows" {...props}>
    <Grid.Table aria-label="Rows">
      <Grid.Head>
        <Grid.Row>
          <Grid.ColumnHeader column="name" data-testid="header">
            <Grid.SortTrigger data-testid="sort">Name</Grid.SortTrigger>
          </Grid.ColumnHeader>
        </Grid.Row>
      </Grid.Head>
      <Grid.Body>
        {["a", "b"].map((v) => (
          <Grid.Row key={v} value={v} data-testid={`row-${v}`}>
            <Grid.Cell data-testid={v}>{v}</Grid.Cell>
          </Grid.Row>
        ))}
      </Grid.Body>
    </Grid.Table>
  </Grid.Root>
);
/** `disabled` goes to the Root; without a Chips part a chosen value shows on its Option. */
export const combobox = (props: Props) => (
  <Combobox.Root name="drink" {...props}>
    <Combobox.Input aria-label="Drink" data-testid="input" />
    <Combobox.Popup>
      <Combobox.List>
        <Combobox.Option value="a">A</Combobox.Option>
        <Combobox.Option value="b" data-testid="b">
          B
        </Combobox.Option>
      </Combobox.List>
    </Combobox.Popup>
  </Combobox.Root>
);
const openCombobox = async (user: User) => {
  await user.click(screen.getByTestId("input"));
  await user.keyboard("{ArrowDown}");
  await flushTasks(2);
};
const hidden = (name: string) =>
  [...document.querySelectorAll<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)].map(
    (el) => el.value,
  );
/** An item's props go to the item, the rest of the menu is fixed. */
const menu = (item: ReactNode) => (
  <Menu.Root>
    <Menu.Trigger data-testid="menu">View</Menu.Trigger>
    <Menu.Popup aria-label="View">{item}</Menu.Popup>
  </Menu.Root>
);
const openMenu = async (user: User) => {
  await user.click(screen.getByTestId("menu"));
  await flushTasks(2);
};

/** The range input of the Thumb with this test id. */
const range = (id: string) => screen.getByTestId(id).querySelector<HTMLInputElement>("input")!;

/** One gesture of a range input: its `input` events, then its `change`. */
export async function slide(id: string, ...values: readonly string[]): Promise<void> {
  const thumb = range(id);
  if (thumb.disabled) return;
  for (const value of values) {
    await act(async () => {
      fireEvent.input(thumb, { target: { value } });
    });
  }
  await act(async () => {
    thumb.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

const LIST = { action: "valueChangeAction", state: "value" } as const;
const ADD_B = { added: ["b"], removed: [] } as const;
const DROP_B = { added: [], removed: ["b"] } as const;
/** A set-valued selection that starts at `["a"]` and gets `"b"`. */
const SET = {
  ...LIST,
  initial: { defaultValue: ["a"] },
  controlled: { value: ["a"] },
  entry: { value: ["a", "b"], ...ADD_B },
} as const;
const SET_RESET: Values = { value: ["a"], ...DROP_B };
/** A single selection that starts at `"a"` and becomes `"b"`. */
const ONE = {
  ...LIST,
  initial: { defaultValue: "a" },
  controlled: { value: "a" },
  entry: { value: "b" },
} as const;
const SWITCH: Values = { value: "b", added: ["b"], removed: ["a"] };
const selectedB = () => attr(q("b"), "aria-selected");

export const stateRows: readonly StateRow[] = [
  {
    label: "Collapsible open",
    component: "Collapsible",
    state: "open",
    action: "openChangeAction",
    initial: { defaultOpen: false },
    controlled: { open: false },
    render: (props) => (
      <Collapsible.Root {...props}>
        <Collapsible.Trigger data-testid="t">More</Collapsible.Trigger>
        <Collapsible.Panel>Text</Collapsible.Panel>
      </Collapsible.Root>
    ),
    change: click("t"),
    shown: () => has(q("t"), "data-open"),
    entry: { value: true },
  },
  {
    ...SET,
    label: "Accordion value",
    component: "Accordion",
    render: accordion,
    change: click("b"),
    shown: () => has(q("b"), "data-open"),
  },
  {
    ...ONE,
    label: "Accordion value, exclusive",
    component: "Accordion",
    render: (props) => accordion({ exclusive: true, ...props }),
    change: click("b"),
    shown: () => has(q("b"), "data-open"),
    entry: SWITCH,
  },
  {
    ...ONE,
    label: "Tabs value",
    component: "Tabs",
    render: (props) => (
      <Tabs.Root {...props}>
        <Tabs.List aria-label="Views">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b" data-testid="b">
            B
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a">Panel A</Tabs.Panel>
        <Tabs.Panel value="b">Panel B</Tabs.Panel>
      </Tabs.Root>
    ),
    change: click("b"),
    shown: selectedB,
  },
  {
    label: "Toggle pressed",
    component: "Toggle",
    state: "pressed",
    action: "pressedChangeAction",
    initial: { defaultPressed: false },
    controlled: { pressed: false },
    render: (props) => (
      <Toggle data-testid="t" {...props}>
        Bold
      </Toggle>
    ),
    change: click("t"),
    shown: () => attr(q("t"), "aria-pressed"),
    entry: { value: true },
  },
  {
    ...SET,
    label: "ToggleGroup value",
    component: "ToggleGroup",
    render: toggleGroup,
    change: click("b"),
    shown: () => has(q("b"), "data-pressed"),
  },
  {
    ...ONE,
    label: "ToggleGroup value, exclusive",
    component: "ToggleGroup",
    render: (props) => toggleGroup({ exclusive: true, ...props }),
    change: click("b"),
    shown: () => has(q("b"), "data-pressed"),
    entry: SWITCH,
  },
  ...([Checkbox, Switch] as const).map((Control, i): StateRow => {
    const component = i === 0 ? "Checkbox" : "Switch";
    return {
      label: `${component} checked`,
      component,
      state: "checked",
      action: "checkedChangeAction",
      initial: { defaultChecked: false },
      controlled: { checked: false },
      render: (props) => <Control aria-label="News" data-testid="t" {...props} />,
      change: click("t"),
      shown: () => screen.getByTestId<HTMLInputElement>("t").checked,
      entry: { value: true },
      reset: { value: false },
    };
  }),
  {
    ...SET,
    label: "CheckboxGroup value",
    component: "CheckboxGroup",
    render: (props) => (
      <CheckboxGroup.Root name="fruit" {...props}>
        <CheckboxGroup.Label>Fruit</CheckboxGroup.Label>
        <CheckboxGroup.Item value="a" aria-label="a" />
        <CheckboxGroup.Item value="b" aria-label="b" data-testid="b" />
      </CheckboxGroup.Root>
    ),
    change: click("b"),
    shown: () => screen.getByTestId<HTMLInputElement>("b").checked,
    reset: SET_RESET,
  },
  {
    ...ONE,
    label: "RadioGroup value",
    component: "RadioGroup",
    render: (props) => (
      <RadioGroup.Root name="size" {...props}>
        <RadioGroup.Label>Size</RadioGroup.Label>
        <RadioGroup.Item value="a" aria-label="a" />
        <RadioGroup.Item value="b" aria-label="b" data-testid="b" />
      </RadioGroup.Root>
    ),
    change: click("b"),
    shown: () => screen.getByTestId<HTMLInputElement>("b").checked,
    reset: { value: "a" },
  },
  {
    ...ONE,
    label: "Select value",
    component: "Select",
    render: (props) => (
      <Select.Root aria-label="Size" data-testid="t" {...props}>
        <Select.Option value="a">A</Select.Option>
        <Select.Option value="b">B</Select.Option>
      </Select.Root>
    ),
    change: (user) => user.selectOptions(screen.getByTestId("t"), "b"),
    shown: () => screen.getByTestId<HTMLSelectElement>("t").value === "b",
    reset: { value: "a" },
  },
  {
    ...SET,
    label: "MultiSelect value",
    component: "MultiSelect",
    render: (props) => (
      <MultiSelect.Root name="toppings" {...props}>
        <MultiSelect.Label>Toppings</MultiSelect.Label>
        <MultiSelect.Trigger data-testid="trigger">
          <MultiSelect.Value />
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List>
            <MultiSelect.Option value="a">A</MultiSelect.Option>
            <MultiSelect.Option value="b" data-testid="b">
              B
            </MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
    open: async (user) => {
      await user.click(screen.getByTestId("trigger"));
      await flushTasks(2);
    },
    change: click("b"),
    shown: () => hidden("toppings").includes("b"),
    reset: SET_RESET,
  },
  {
    ...ONE,
    label: "Combobox value",
    component: "Combobox",
    render: combobox,
    open: openCombobox,
    change: click("b"),
    shown: () => hidden("drink").includes("b"),
    reset: { value: "a" },
  },
  {
    ...SET,
    label: "Combobox value, multiple",
    component: "Combobox",
    render: (props) => combobox({ selectionMode: "multiple", ...props }),
    open: openCombobox,
    change: click("b"),
    shown: () => hidden("drink").includes("b"),
    reset: SET_RESET,
  },
  {
    ...ONE,
    label: "Calendar value",
    component: "Calendar",
    needsTemporal: true,
    initial: { defaultValue: "2027-01-14" },
    controlled: { value: "2027-01-14" },
    entry: { value: "2027-01-15" },
    render: (props) => (
      <Calendar.Root name="day" locale="en-US" {...props}>
        <Calendar.Heading />
        <Calendar.Grid>
          <Calendar.Month>
            <Calendar.Days>
              {(date) => <Calendar.Day date={date} data-testid={date.toString()} />}
            </Calendar.Days>
          </Calendar.Month>
        </Calendar.Grid>
      </Calendar.Root>
    ),
    change: click("2027-01-15"),
    shown: () => attr(q("2027-01-15"), "aria-selected"),
    reset: { value: "2027-01-14" },
  },
  {
    ...ONE,
    label: "Listbox value",
    component: "Listbox",
    render: listbox,
    change: click("b"),
    shown: selectedB,
    reset: { value: "a" },
  },
  {
    ...SET,
    label: "Listbox value, multiple",
    component: "Listbox",
    render: (props) => listbox({ selectionMode: "multiple", ...props }),
    change: click("b"),
    shown: selectedB,
    reset: SET_RESET,
  },
  {
    ...ONE,
    label: "Tree value",
    component: "Tree",
    render: (props) => tree({ selectionMode: "single", ...props }),
    change: click("b"),
    shown: selectedB,
  },
  {
    ...SET,
    label: "Tree value, multiple",
    component: "Tree",
    render: (props) => tree({ selectionMode: "multiple", ...props }),
    change: click("b"),
    shown: selectedB,
  },
  {
    label: "Tree open",
    component: "Tree",
    state: "open",
    action: "openChangeAction",
    initial: { defaultOpen: ["a"] },
    controlled: { open: ["a"] },
    render: (props) => (
      <Tree.Root {...props}>
        <Tree.List aria-label="Files">
          {["a", "b"].map((v) => (
            <Tree.Item key={v} value={v} branch>
              <Tree.Row data-testid={v}>{v}</Tree.Row>
              <Tree.Group>
                <Tree.Item value={`${v}/x`}>
                  <Tree.Row>x</Tree.Row>
                </Tree.Item>
              </Tree.Group>
            </Tree.Item>
          ))}
        </Tree.List>
      </Tree.Root>
    ),
    change: click("b"),
    shown: () => has(q("b"), "data-open"),
    entry: { value: ["a", "b"], ...ADD_B },
  },
  {
    ...ONE,
    label: "Grid value",
    component: "Grid",
    render: (props) => grid({ selectionMode: "single", ...props }),
    change: click("b"),
    shown: () => attr(q("row-b"), "aria-selected"),
    reset: { value: "a" },
  },
  {
    ...SET,
    label: "Grid value, multiple",
    component: "Grid",
    render: (props) => grid({ selectionMode: "multiple", ...props }),
    change: click("b"),
    shown: () => attr(q("row-b"), "aria-selected"),
    reset: SET_RESET,
  },
  {
    label: "Grid sort",
    component: "Grid",
    state: "sort",
    action: "sortChangeAction",
    initial: { defaultSort: null },
    controlled: { sort: null },
    render: grid,
    change: click("sort"),
    shown: () => has(q("sort"), "data-sort"),
    entry: { value: { column: "name", direction: "ascending" } },
  },
  {
    label: "Menu checked",
    component: "Menu",
    state: "checked",
    action: "checkedChangeAction",
    initial: { defaultChecked: false },
    controlled: { checked: false },
    render: (props) =>
      menu(
        <Menu.CheckboxItem data-testid="t" {...props}>
          Grid lines
        </Menu.CheckboxItem>,
      ),
    open: openMenu,
    change: click("t"),
    shown: () => attr(q("t"), "aria-checked"),
    entry: { value: true },
  },
  {
    ...ONE,
    label: "Menu value",
    component: "Menu",
    render: ({ disabled, ...props }) =>
      menu(
        <Menu.RadioGroup {...props}>
          <Menu.RadioItem value="a">A</Menu.RadioItem>
          <Menu.RadioItem value="b" data-testid="b" disabled={disabled}>
            B
          </Menu.RadioItem>
        </Menu.RadioGroup>,
      ),
    open: openMenu,
    change: click("b"),
    shown: () => attr(q("b"), "aria-checked"),
  },
  {
    label: "Slider value",
    component: "Slider",
    state: "value",
    action: "valueCommitAction",
    initial: { defaultValue: 1 },
    controlled: { value: 1 },
    render: (props) => (
      <Slider.Root {...props}>
        <Slider.Track>
          <Slider.Thumb aria-label="Volume" data-testid="t" />
        </Slider.Track>
      </Slider.Root>
    ),
    change: () => slide("t", "11"),
    shown: () => range("t").value === "11",
    entry: { value: 11 },
    reset: { value: 1 },
  },
  {
    label: "NumberField value",
    component: "NumberField",
    state: "value",
    action: "valueCommitAction",
    initial: { defaultValue: 1 },
    controlled: { value: 1 },
    render: (props) => (
      <NumberField.Root {...props}>
        <NumberField.Input aria-label="Seats" data-testid="t" />
      </NumberField.Root>
    ),
    change: async (user) => {
      await user.click(screen.getByTestId("t"));
      await user.keyboard("{ArrowUp}");
    },
    shown: () => screen.getByTestId<HTMLInputElement>("t").value === "2",
    entry: { value: 2 },
    reset: { value: 1 },
  },
  {
    label: "DatePicker value",
    component: "DatePicker",
    needsTemporal: true,
    state: "value",
    action: "valueChangeAction",
    initial: { defaultValue: "2027-01-14" },
    controlled: { value: "2027-01-14" },
    render: (props) => (
      <DatePicker.Root locale="en-US" {...props}>
        <DatePicker.Input aria-label="Due" data-testid="t" />
      </DatePicker.Root>
    ),
    change: async (user) => {
      await user.clear(screen.getByTestId("t"));
      await user.type(screen.getByTestId("t"), "1/15/2027");
      await user.tab();
    },
    shown: () => screen.getByTestId<HTMLInputElement>("t").value === "01/15/2027",
    entry: { value: "2027-01-15" },
    reset: { value: "2027-01-14" },
  },
  {
    label: "DateField value",
    component: "DateField",
    needsTemporal: true,
    state: "value",
    action: "valueChangeAction",
    initial: { defaultValue: "2027-01-14" },
    controlled: { value: "2027-01-14" },
    render: (props) => (
      <DateField.Root locale="en-US" {...props}>
        <DateField.Input aria-label="Due" data-testid="t" />
      </DateField.Root>
    ),
    change: async (user) => {
      await user.clear(screen.getByTestId("t"));
      await user.type(screen.getByTestId("t"), "1/15/2027");
      await user.tab();
    },
    shown: () => screen.getByTestId<HTMLInputElement>("t").value === "01/15/2027",
    entry: { value: "2027-01-15" },
    reset: { value: "2027-01-14" },
  },
  {
    label: "TextField value",
    component: "TextField",
    state: "value",
    action: "valueCommitAction",
    initial: { defaultValue: "a" },
    controlled: { value: "a" },
    render: (props) => <TextField aria-label="Name" data-testid="t" {...props} />,
    change: async (user) => {
      await user.type(screen.getByTestId("t"), "b");
      await user.tab();
    },
    shown: () => screen.getByTestId<HTMLInputElement>("t").value === "ab",
    entry: { value: "ab" },
    reset: { value: "a" },
  },
];

/** The rows this runtime can render. */
export const runnableStateRows = stateRows.filter((row) => hasTemporal || !row.needsTemporal);
