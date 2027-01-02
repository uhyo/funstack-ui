// Every action prop of the library except `Form.Root action` (conventions 2.1), each with one way
// to make its part call it: the rows of `dispatch-paths.test.tsx`. A new action prop needs a row
// here: a row there compares the list with the declarations.
import { act, fireEvent, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { Accordion } from "../accordion/index.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Calendar } from "../calendar/index.js";
import { DateField } from "../date-field/index.js";
import { DatePicker } from "../date-picker/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Checkbox } from "../checkbox/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { FileUpload } from "../file-upload/index.js";
import { Grid } from "../grid/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Listbox } from "../listbox/index.js";
import { Menu } from "../menu/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { Popover } from "../popover/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { Slider } from "../slider/index.js";
import { Switch } from "../switch/index.js";
import { Tabs } from "../tabs/index.js";
import { TagGroup } from "../tag-group/index.js";
import { TextField } from "../text-field/index.js";
import { Toast } from "../toast/index.js";
import type { ToastManager } from "../toast/index.js";
import { ToggleGroup } from "../toggle-group/index.js";
import { Toggle } from "../toggle/index.js";
import { Tree } from "../tree/index.js";
import { setNativeValue } from "./drivers/slider.js";
import { setFiles, textFile } from "./file-upload-helpers.js";
import { hasTemporal } from "./temporal.js";

export type RowAction = () => unknown;

export interface ActionPropRow {
  /** The part, as the library's messages name it. */
  readonly part: string;
  readonly prop: string;
  /** Not rendered where the runtime has no `Temporal` (Node 24). */
  readonly needsTemporal?: boolean;
  readonly ui: (action: RowAction, manager: ToastManager) => ReactNode;
  /** Makes the part call the action. Default: a click on `[data-testid=part]`. */
  readonly activate?: () => void;
}

export const partOf = (): HTMLElement => screen.getByTestId("part");
const click = (): void => void fireEvent.click(partOf());
const type = (text: string, commit?: "Enter"): void => {
  const input = partOf() as HTMLInputElement;
  input.focus();
  setNativeValue(input, text);
  fireEvent.input(input);
  if (commit !== undefined) fireEvent.keyDown(input, { key: commit });
};

const dialogClose = (Root: typeof Dialog.Root, Popup: typeof Dialog.Popup, close: ReactNode) => (
  <Root defaultOpen>
    <Popup aria-label="Edit">{close}</Popup>
  </Root>
);

export const actionPropRows: readonly ActionPropRow[] = [
  {
    part: "Accordion.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <Accordion.Root defaultValue={[]} valueChangeAction={action}>
        <Accordion.Item value="a">
          <Accordion.Trigger data-testid="part">A</Accordion.Trigger>
          <Accordion.Panel>Panel</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
    ),
  },
  {
    part: "AlertDialog.Action",
    prop: "action",
    ui: (action) => (
      <AlertDialog.Root defaultOpen>
        <AlertDialog.Popup>
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Description>It is gone then.</AlertDialog.Description>
          <AlertDialog.Action data-testid="part" action={action}>
            Go
          </AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    part: "AlertDialog.Root",
    prop: "openChangeAction",
    ui: (action) => (
      <AlertDialog.Root openChangeAction={action}>
        <AlertDialog.Trigger data-testid="part">Open</AlertDialog.Trigger>
        <AlertDialog.Popup>
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Description>It is gone then.</AlertDialog.Description>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    part: "Button",
    prop: "action",
    ui: (action) => (
      <Button data-testid="part" action={action}>
        Go
      </Button>
    ),
  },
  {
    part: "Checkbox",
    prop: "checkedChangeAction",
    ui: (action) => <Checkbox data-testid="part" aria-label="C" checkedChangeAction={action} />,
  },
  {
    part: "CheckboxGroup.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <CheckboxGroup.Root aria-label="G" valueChangeAction={action}>
        <CheckboxGroup.Item data-testid="part" value="a" aria-label="A" />
      </CheckboxGroup.Root>
    ),
  },
  {
    part: "Collapsible.Root",
    prop: "openChangeAction",
    ui: (action) => (
      <Collapsible.Root defaultOpen={false} openChangeAction={action}>
        <Collapsible.Trigger data-testid="part">More</Collapsible.Trigger>
        <Collapsible.Panel>Panel</Collapsible.Panel>
      </Collapsible.Root>
    ),
  },
  {
    part: "Combobox.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <Combobox.Root defaultValue={null} defaultOpen valueChangeAction={action}>
        <Combobox.Input aria-label="Country" />
        <Combobox.Popup>
          <Combobox.List aria-label="Countries">
            <Combobox.Option value="fr" data-testid="part">
              France
            </Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    part: "Combobox.Root",
    prop: "openChangeAction",
    ui: (action) => (
      <Combobox.Root defaultValue={null} openChangeAction={action}>
        <Combobox.Input aria-label="Country" />
        <Combobox.Trigger data-testid="part">Open</Combobox.Trigger>
        <Combobox.Popup>
          <Combobox.List aria-label="Countries">
            <Combobox.Option value="fr">France</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    part: "Dialog.Close",
    prop: "action",
    ui: (action) =>
      dialogClose(
        Dialog.Root,
        Dialog.Popup,
        <Dialog.Close data-testid="part" action={action}>
          Go
        </Dialog.Close>,
      ),
  },
  {
    part: "Dialog.Root",
    prop: "openChangeAction",
    ui: (action) => (
      <Dialog.Root openChangeAction={action}>
        <Dialog.Trigger data-testid="part">Open</Dialog.Trigger>
        <Dialog.Popup aria-label="Edit">Content</Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    part: "Drawer.Close",
    prop: "action",
    ui: (action) => (
      <Drawer.Root defaultOpen>
        <Drawer.Popup aria-label="Edit">
          <Drawer.Close data-testid="part" action={action}>
            Go
          </Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    ),
  },
  {
    part: "Drawer.Root",
    prop: "openChangeAction",
    ui: (action) => (
      <Drawer.Root openChangeAction={action}>
        <Drawer.Trigger data-testid="part">Open</Drawer.Trigger>
        <Drawer.Popup aria-label="Edit">Content</Drawer.Popup>
      </Drawer.Root>
    ),
  },
  {
    part: "Grid.Root",
    prop: "sortChangeAction",
    ui: (action) => (
      <Grid.Root selectionMode="none" defaultSort={null} sortChangeAction={action}>
        <Grid.Table aria-label="T">
          <Grid.Head>
            <Grid.Row>
              <Grid.ColumnHeader column="name">
                <Grid.SortTrigger data-testid="part">Name</Grid.SortTrigger>
              </Grid.ColumnHeader>
            </Grid.Row>
          </Grid.Head>
          <Grid.Body>
            <Grid.Row value="a">
              <Grid.Cell>A</Grid.Cell>
            </Grid.Row>
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>
    ),
  },
  {
    part: "Grid.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <Grid.Root selectionMode="single" defaultValue={null} valueChangeAction={action}>
        <Grid.Table aria-label="T">
          <Grid.Body>
            <Grid.Row value="a" data-testid="part">
              <Grid.Cell>A</Grid.Cell>
            </Grid.Row>
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>
    ),
  },
  {
    part: "HoverCard.Root",
    prop: "openChangeAction",
    ui: (action) => (
      <HoverCard.Root delay={0} openChangeAction={action}>
        <HoverCard.Trigger href="#a" data-testid="part">
          Ada
        </HoverCard.Trigger>
        <HoverCard.Popup>Card</HoverCard.Popup>
      </HoverCard.Root>
    ),
    activate: () => partOf().focus(),
  },
  {
    part: "Calendar.Root",
    prop: "valueChangeAction",
    needsTemporal: true,
    ui: (action) => (
      <Calendar.Root defaultMonth="2027-01" locale="en-US" valueChangeAction={action}>
        <Calendar.Grid aria-label="Due">
          <Calendar.Month>
            <Calendar.Days>
              {(date) => (
                <Calendar.Day date={date} data-testid={date.day === 15 ? "part" : undefined} />
              )}
            </Calendar.Days>
          </Calendar.Month>
        </Calendar.Grid>
      </Calendar.Root>
    ),
  },
  {
    part: "DateField.Root",
    prop: "valueChangeAction",
    needsTemporal: true,
    ui: (action) => (
      <DateField.Root locale="en-US" valueChangeAction={action}>
        <DateField.Input data-testid="part" aria-label="Due" />
      </DateField.Root>
    ),
    activate: () => type("1/15/2027", "Enter"),
  },
  {
    part: "DatePicker.Root",
    prop: "valueChangeAction",
    needsTemporal: true,
    ui: (action) => (
      <DatePicker.Root locale="en-US" valueChangeAction={action}>
        <DatePicker.Input data-testid="part" aria-label="Due" />
      </DatePicker.Root>
    ),
    activate: () => type("1/15/2027", "Enter"),
  },
  {
    part: "DatePicker.Root",
    prop: "openChangeAction",
    needsTemporal: true,
    ui: (action) => (
      <DatePicker.Root locale="en-US" openChangeAction={action}>
        <DatePicker.Input aria-label="Due" />
        <DatePicker.Trigger data-testid="part">Choose</DatePicker.Trigger>
        <DatePicker.Popup aria-label="Due">popup</DatePicker.Popup>
      </DatePicker.Root>
    ),
    activate: () => click(),
  },
  {
    part: "Listbox.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <Listbox.Root selectionMode="single" defaultValue={null} valueChangeAction={action}>
        <Listbox.List aria-label="L">
          <Listbox.Option value="a" data-testid="part">
            A
          </Listbox.Option>
        </Listbox.List>
      </Listbox.Root>
    ),
  },
  {
    part: "Menu.CheckboxItem",
    prop: "checkedChangeAction",
    ui: (action) => (
      <Menu.Root defaultOpen>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup>
          <Menu.CheckboxItem data-testid="part" checkedChangeAction={action}>
            Wrap
          </Menu.CheckboxItem>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  {
    part: "Menu.Item",
    prop: "action",
    ui: (action) => (
      <Menu.Root defaultOpen>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item data-testid="part" action={action}>
            Go
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  {
    part: "Menu.RadioGroup",
    prop: "valueChangeAction",
    ui: (action) => (
      <Menu.Root defaultOpen>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup>
          <Menu.RadioGroup aria-label="Size" defaultValue="s" valueChangeAction={action}>
            <Menu.RadioItem value="s">S</Menu.RadioItem>
            <Menu.RadioItem value="m" data-testid="part">
              M
            </Menu.RadioItem>
          </Menu.RadioGroup>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  {
    part: "Menu.Root",
    prop: "openChangeAction",
    ui: (action) => (
      <Menu.Root openChangeAction={action}>
        <Menu.Trigger data-testid="part">Menu</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item>Go</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  {
    part: "MultiSelect.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <MultiSelect.Root defaultOpen valueChangeAction={action}>
        <MultiSelect.Trigger aria-label="Toppings">
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List aria-label="Toppings">
            <MultiSelect.Option value="ham" data-testid="part">
              Ham
            </MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  {
    part: "MultiSelect.Root",
    prop: "openChangeAction",
    ui: (action) => (
      <MultiSelect.Root openChangeAction={action}>
        <MultiSelect.Trigger aria-label="Toppings" data-testid="part">
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List aria-label="Toppings">
            <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  {
    part: "NavigationMenu.Item",
    prop: "openChangeAction",
    ui: (action) => (
      <NavigationMenu.Root aria-label="Site">
        <NavigationMenu.List>
          <NavigationMenu.Item openChangeAction={action}>
            <NavigationMenu.Trigger data-testid="part">Docs</NavigationMenu.Trigger>
            <NavigationMenu.Popup>Panel</NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
  },
  ...(["valueChangeAction", "valueCommitAction"] as const).map((prop): ActionPropRow => ({
    part: "NumberField.Root",
    prop,
    ui: (action) => (
      <NumberField.Root defaultValue={1} {...{ [prop]: action }}>
        <NumberField.Input data-testid="part" aria-label="Seats" />
      </NumberField.Root>
    ),
    activate: () => {
      partOf().focus();
      fireEvent.keyDown(partOf(), { key: "ArrowUp" });
    },
  })),
  {
    part: "OTPField.Root",
    prop: "completeAction",
    ui: (action) => (
      <OTPField.Root length={2} completeAction={action}>
        <OTPField.Input data-testid="part" aria-label="Code" />
      </OTPField.Root>
    ),
    activate: () => type("12"),
  },
  {
    part: "Popover.Close",
    prop: "action",
    ui: (action) => (
      <Popover.Root defaultOpen>
        <Popover.Trigger>Share</Popover.Trigger>
        <Popover.Popup aria-label="Share">
          <Popover.Close data-testid="part" action={action}>
            Go
          </Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    ),
  },
  {
    part: "Popover.Root",
    prop: "openChangeAction",
    ui: (action) => (
      <Popover.Root openChangeAction={action}>
        <Popover.Trigger data-testid="part">Share</Popover.Trigger>
        <Popover.Popup aria-label="Share">Content</Popover.Popup>
      </Popover.Root>
    ),
  },
  {
    part: "RadioGroup.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <RadioGroup.Root aria-label="Size" valueChangeAction={action}>
        <RadioGroup.Item value="s" aria-label="S" data-testid="part" />
      </RadioGroup.Root>
    ),
  },
  {
    part: "Select.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <Select.Root aria-label="Size" defaultValue="s" valueChangeAction={action} data-testid="part">
        <Select.Option value="s">S</Select.Option>
        <Select.Option value="m">M</Select.Option>
      </Select.Root>
    ),
    activate: () => void fireEvent.change(partOf(), { target: { value: "m" } }),
  },
  ...(["valueChangeAction", "valueCommitAction"] as const).map((prop): ActionPropRow => ({
    part: "Slider.Root",
    prop,
    ui: (action) => (
      <Slider.Root defaultValue={1} {...{ [prop]: action }}>
        <Slider.Track>
          <Slider.Thumb aria-label="Volume" data-testid="part" />
        </Slider.Track>
      </Slider.Root>
    ),
    activate: () => {
      const input = partOf().querySelector("input") ?? (partOf() as HTMLInputElement);
      setNativeValue(input, "5");
      fireEvent.input(input);
      fireEvent.change(input);
    },
  })),
  {
    part: "Switch",
    prop: "checkedChangeAction",
    ui: (action) => <Switch data-testid="part" aria-label="S" checkedChangeAction={action} />,
  },
  {
    part: "Tabs.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <Tabs.Root defaultValue="a" valueChangeAction={action}>
        <Tabs.List aria-label="T">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b" data-testid="part">
            B
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a">Panel A</Tabs.Panel>
        <Tabs.Panel value="b">Panel B</Tabs.Panel>
      </Tabs.Root>
    ),
  },
  {
    part: "FileUpload.Root",
    prop: "removeAction",
    ui: (action) => (
      <FileUpload.Root uploadAction={() => "id"} removeAction={action}>
        <FileUpload.Trigger
          // In the input when the Root mounts: adopted, and uploaded at once.
          inputRef={(input) => {
            if (input !== null && !input.files?.length) setFiles(input, [textFile("a.txt")]);
          }}
        >
          Choose
        </FileUpload.Trigger>
        <FileUpload.List>
          {({ items }) =>
            items.map((item) => (
              <FileUpload.Item key={item.id} item={item}>
                <FileUpload.Remove data-testid="part">x</FileUpload.Remove>
              </FileUpload.Item>
            ))
          }
        </FileUpload.List>
      </FileUpload.Root>
    ),
  },
  {
    part: "TagGroup.Root",
    prop: "removeAction",
    ui: (action) => (
      <TagGroup.Root removeAction={action}>
        <TagGroup.Label>Labels</TagGroup.Label>
        <TagGroup.List>
          <TagGroup.Tag value="bug">
            bug
            <TagGroup.Remove data-testid="part">x</TagGroup.Remove>
          </TagGroup.Tag>
          <TagGroup.Tag value="docs">docs</TagGroup.Tag>
        </TagGroup.List>
      </TagGroup.Root>
    ),
  },
  {
    part: "TextField",
    prop: "valueCommitAction",
    ui: (action) => (
      <TextField data-testid="part" aria-label="Name" defaultValue="" valueCommitAction={action} />
    ),
    activate: () => type("Ada", "Enter"),
  },
  {
    part: "Toast.Action",
    prop: "action",
    ui: (action, manager) => (
      <Toast.Viewport manager={manager}>
        {({ toasts }) =>
          toasts.map((toast) => (
            <Toast.Root key={toast.id} toast={toast}>
              <Toast.Action data-testid="part" action={action}>
                Go
              </Toast.Action>
            </Toast.Root>
          ))
        }
      </Toast.Viewport>
    ),
  },
  {
    part: "Toggle",
    prop: "pressedChangeAction",
    ui: (action) => (
      <Toggle data-testid="part" pressedChangeAction={action}>
        B
      </Toggle>
    ),
  },
  {
    part: "ToggleGroup.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <ToggleGroup.Root aria-label="G" defaultValue={[]} valueChangeAction={action}>
        <ToggleGroup.Item value="a" data-testid="part">
          A
        </ToggleGroup.Item>
      </ToggleGroup.Root>
    ),
  },
  {
    part: "Tree.Root",
    prop: "openChangeAction",
    ui: (action) => (
      <Tree.Root selectionMode="none" defaultOpen={[]} openChangeAction={action}>
        <Tree.List aria-label="Files">
          <Tree.Item value="src" branch>
            <Tree.Row data-testid="part">src</Tree.Row>
            <Tree.Group>
              <Tree.Item value="a">
                <Tree.Row>a</Tree.Row>
              </Tree.Item>
            </Tree.Group>
          </Tree.Item>
        </Tree.List>
      </Tree.Root>
    ),
  },
  {
    part: "Tree.Root",
    prop: "valueChangeAction",
    ui: (action) => (
      <Tree.Root selectionMode="single" defaultValue={null} valueChangeAction={action}>
        <Tree.List aria-label="Files">
          <Tree.Item value="a">
            <Tree.Row data-testid="part">a</Tree.Row>
          </Tree.Item>
        </Tree.List>
      </Tree.Root>
    ),
  },
];

/** The rows this runtime can render. */
export const runnableActionPropRows = actionPropRows.filter(
  (row) => hasTemporal || !row.needsTemporal,
);

/** Activates a row's part, outside `act` when the row left React's act environment. */
export function activateRow(row: ActionPropRow): void {
  const activate = row.activate ?? click;
  if ((globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT === true) {
    act(activate);
  } else activate();
}
