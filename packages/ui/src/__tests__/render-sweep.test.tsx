// #243 (conventions 1.4 "Merged refs"): every public part that accepts `render`, rendered with a
// `render` element whose component merges refs React-18-style (`OldStyleRef`: a new function per
// render, no cleanup, like react-router's `Link`), then re-rendered several times. React calls
// the part's merged ref with `null` and the element again on each re-render; no part may throw,
// warn, or leave a listener behind. `RENDER_PARTS` is typed from the package's exports
// (render-parts.ts), so a new part with `render` fails the type check until it is swept here.
//
// #255 (conventions 3.6.2, testing.md "Unavailable click (sweep)"), the second half of the file:
// every part that can be unavailable, in each element form, context and disabled source, clicked
// while unavailable. `UNAVAILABLE_PARTS` is typed the same way (`DisabledPart`).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Accordion } from "../accordion/index.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Avatar } from "../avatar/index.js";
import { Button } from "../button/index.js";
import { Calendar } from "../calendar/index.js";
import { DateField } from "../date-field/index.js";
import { DatePicker } from "../date-picker/index.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Field } from "../field/index.js";
import { FileUpload } from "../file-upload/index.js";
import { Form } from "../form/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { Listbox } from "../listbox/index.js";
import { TagGroup } from "../tag-group/index.js";
import { Tree } from "../tree/index.js";
import { Grid } from "../grid/index.js";
import { Menubar } from "../menubar/index.js";
import { Meter } from "../meter/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { Popover } from "../popover/index.js";
import { Progress } from "../progress/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { Separator } from "../separator/index.js";
import { Slider } from "../slider/index.js";
import { Switch } from "../switch/index.js";
import { Tabs } from "../tabs/index.js";
import { TextField } from "../text-field/index.js";
import { createToastManager, Toast } from "../toast/index.js";
import type { ToastManager } from "../toast/index.js";
import { Toggle } from "../toggle/index.js";
import { ToggleGroup } from "../toggle-group/index.js";
import { Toolbar } from "../toolbar/index.js";
import { Tooltip } from "../tooltip/index.js";
import { pick, stubObjectUrls } from "./file-upload-helpers.js";
import { flushTasks, setupUser } from "./helpers.js";
import { watchShow } from "./overlay-helpers.js";
import { hasTemporal } from "./temporal.js";
import { OldStyleRef, oldStyleNodes, sawNull, trackListeners } from "./old-style-ref.js";
import type { DisabledPart, RenderPart } from "./render-parts.js";

/** Every part that accepts `render`; the type makes the list exhaustive and exact. */
const RENDER_PARTS: Record<RenderPart, true> = {
  "Accordion.Root": true,
  "Accordion.Item": true,
  "Accordion.Trigger": true,
  "Accordion.Panel": true,
  "AlertDialog.Trigger": true,
  "AlertDialog.Popup": true,
  "AlertDialog.Title": true,
  "AlertDialog.Description": true,
  "AlertDialog.Cancel": true,
  "AlertDialog.Action": true,
  "AlertDialog.Form": true,
  "Avatar.Root": true,
  "Avatar.Image": true,
  "Avatar.Fallback": true,
  Button: true,
  "Calendar.Root": true,
  "Calendar.Heading": true,
  "Calendar.Previous": true,
  "Calendar.Next": true,
  "Calendar.Grid": true,
  "Calendar.Weekdays": true,
  "Calendar.Month": true,
  "Calendar.Day": true,
  "DatePicker.Root": true,
  "DatePicker.Label": true,
  "DatePicker.Input": true,
  "DatePicker.Format": true,
  "DatePicker.Value": true,
  "DatePicker.Trigger": true,
  "DatePicker.Popup": true,
  "DatePicker.Calendar": true,
  "DateField.Root": true,
  "DateField.Label": true,
  "DateField.Input": true,
  "DateField.Format": true,
  "DateField.Value": true,
  Checkbox: true,
  "CheckboxGroup.Root": true,
  "CheckboxGroup.Label": true,
  "CheckboxGroup.Item": true,
  "CheckboxGroup.Parent": true,
  "Collapsible.Root": true,
  "Collapsible.Trigger": true,
  "Collapsible.Panel": true,
  "Combobox.Label": true,
  "Combobox.Input": true,
  "Combobox.Trigger": true,
  "Combobox.Clear": true,
  "Combobox.Popup": true,
  "Combobox.List": true,
  "Combobox.Option": true,
  "Combobox.Group": true,
  "Combobox.GroupLabel": true,
  "Combobox.Empty": true,
  "Combobox.Status": true,
  "Combobox.Chips": true,
  "Combobox.Chip": true,
  "Combobox.ChipRemove": true,
  "Dialog.Trigger": true,
  "Dialog.Popup": true,
  "Dialog.Close": true,
  "Dialog.Form": true,
  "Dialog.Title": true,
  "Dialog.Description": true,
  "Drawer.Trigger": true,
  "Drawer.Popup": true,
  "Drawer.Title": true,
  "Drawer.Description": true,
  "Drawer.Close": true,
  "Drawer.Form": true,
  "Field.Root": true,
  "Field.Label": true,
  "Field.Control": true,
  "Field.Description": true,
  "Field.Error": true,
  "Form.Root": true,
  "Form.Submit": true,
  "Form.Error": true,
  "HoverCard.Trigger": true,
  "HoverCard.Popup": true,
  "Menu.Trigger": true,
  "Menu.Popup": true,
  "Menu.Item": true,
  "Menu.CheckboxItem": true,
  "Menu.RadioGroup": true,
  "Menu.RadioItem": true,
  "Menu.Group": true,
  "Menu.GroupLabel": true,
  "Menu.Separator": true,
  "Menu.SubmenuTrigger": true,
  "Menu.ContextTrigger": true,
  Menubar: true,
  "Meter.Root": true,
  "Meter.Track": true,
  "Meter.Indicator": true,
  "Meter.Label": true,
  "Meter.Value": true,
  "MultiSelect.Label": true,
  "MultiSelect.Trigger": true,
  "MultiSelect.Value": true,
  "MultiSelect.Popup": true,
  "MultiSelect.List": true,
  "MultiSelect.Option": true,
  "MultiSelect.Group": true,
  "MultiSelect.GroupLabel": true,
  "MultiSelect.Empty": true,
  "MultiSelect.Status": true,
  "Listbox.Label": true,
  "Listbox.List": true,
  "Listbox.Option": true,
  "Listbox.Group": true,
  "Listbox.GroupLabel": true,
  "Listbox.Empty": true,
  "Listbox.Status": true,
  "TagGroup.Label": true,
  "TagGroup.List": true,
  "TagGroup.Tag": true,
  "TagGroup.Remove": true,
  "TagGroup.Empty": true,
  "FileUpload.Trigger": true,
  "FileUpload.DropZone": true,
  "FileUpload.List": true,
  "FileUpload.Item": true,
  "FileUpload.Image": true,
  "FileUpload.Retry": true,
  "FileUpload.Remove": true,
  "Tree.Label": true,
  "Tree.List": true,
  "Tree.Item": true,
  "Tree.Row": true,
  "Tree.Indicator": true,
  "Tree.Group": true,
  "Tree.Status": true,
  "Tree.Empty": true,
  "Grid.Table": true,
  "Grid.Caption": true,
  "Grid.Head": true,
  "Grid.Body": true,
  "Grid.Foot": true,
  "Grid.Row": true,
  "Grid.ColumnHeader": true,
  "Grid.RowHeader": true,
  "Grid.Cell": true,
  "Grid.SortTrigger": true,
  "Grid.SelectRow": true,
  "Grid.SelectAll": true,
  "Grid.Status": true,
  "Grid.Empty": true,
  "NavigationMenu.Root": true,
  "NavigationMenu.List": true,
  "NavigationMenu.Item": true,
  "NavigationMenu.Trigger": true,
  "NavigationMenu.Popup": true,
  "NavigationMenu.Link": true,
  "NumberField.Root": true,
  "NumberField.Label": true,
  "NumberField.Input": true,
  "NumberField.Increment": true,
  "NumberField.Decrement": true,
  "OTPField.Root": true,
  "OTPField.Input": true,
  "OTPField.Slot": true,
  "Popover.Trigger": true,
  "Popover.experimental_InterestTrigger": true,
  "Popover.Popup": true,
  "Popover.Close": true,
  "Popover.Title": true,
  "Popover.Description": true,
  "Progress.Root": true,
  "Progress.Track": true,
  "Progress.Indicator": true,
  "Progress.Label": true,
  "Progress.Value": true,
  "RadioGroup.Root": true,
  "RadioGroup.Label": true,
  "RadioGroup.Item": true,
  "Select.Root": true,
  "Select.Trigger": true,
  "Select.Value": true,
  "Select.Option": true,
  "Select.Group": true,
  "Select.GroupLabel": true,
  "Select.Separator": true,
  Separator: true,
  "Slider.Root": true,
  "Slider.Label": true,
  "Slider.Track": true,
  "Slider.Indicator": true,
  "Slider.Thumb": true,
  "Slider.Value": true,
  Switch: true,
  "Tabs.Root": true,
  "Tabs.List": true,
  "Tabs.Tab": true,
  "Tabs.Panel": true,
  "Tabs.Indicator": true,
  TextField: true,
  "Toast.Viewport": true,
  "Toast.Root": true,
  "Toast.Title": true,
  "Toast.Description": true,
  "Toast.Action": true,
  "Toast.Close": true,
  Toggle: true,
  "ToggleGroup.Root": true,
  "ToggleGroup.Item": true,
  "Toolbar.Root": true,
  "Toolbar.Separator": true,
  "Tooltip.Trigger": true,
  "Tooltip.Popup": true,
  "Tooltip.Arrow": true,
};

/** A `render` element for `part`: an `OldStyleRef` rendering `tag`, changed by every re-render. */
type R = (
  part: RenderPart,
  tag: string,
  props?: Record<string, unknown>,
) => ReactElement<Record<never, never>>;

interface SweepTree {
  readonly name: string;
  readonly ui: (r: R) => ReactNode;
  /** Runs after the mount (adds a toast). */
  readonly setup?: () => Promise<void>;
}

/** Gives the page's file input a picture: the parts of an item are there only then. */
async function pickPicture(): Promise<void> {
  stubObjectUrls();
  await pick([new File(["x"], "a.png", { type: "image/png" })]);
}

let manager: ToastManager = createToastManager();

const TREES: readonly SweepTree[] = [
  {
    name: "Button, Toggle, ToggleGroup, Toolbar, Separator",
    ui: (r) => (
      <>
        <Button render={r("Button", "button")}>Save</Button>
        <Toggle render={r("Toggle", "button")}>Bold</Toggle>
        <ToggleGroup.Root render={r("ToggleGroup.Root", "div")} aria-label="Align">
          <ToggleGroup.Item value="left" render={r("ToggleGroup.Item", "button")}>
            Left
          </ToggleGroup.Item>
        </ToggleGroup.Root>
        <Toolbar.Root render={r("Toolbar.Root", "div")} aria-label="Format">
          <button type="button">Cut</button>
          <Toolbar.Separator render={r("Toolbar.Separator", "hr")} />
          <button type="button">Paste</button>
        </Toolbar.Root>
        <Separator render={r("Separator", "hr")} />
      </>
    ),
  },
  {
    name: "Accordion, Collapsible, Tabs",
    ui: (r) => (
      <>
        <Accordion.Root render={r("Accordion.Root", "div")} defaultValue={["a"]}>
          <Accordion.Item value="a" render={r("Accordion.Item", "details")}>
            <Accordion.Trigger render={r("Accordion.Trigger", "summary")}>A</Accordion.Trigger>
            <Accordion.Panel render={r("Accordion.Panel", "div")}>Panel</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>
        <Collapsible.Root render={r("Collapsible.Root", "details")} defaultOpen>
          <Collapsible.Trigger render={r("Collapsible.Trigger", "summary")}>
            More
          </Collapsible.Trigger>
          <Collapsible.Panel render={r("Collapsible.Panel", "div")}>Panel</Collapsible.Panel>
        </Collapsible.Root>
        <Tabs.Root render={r("Tabs.Root", "div")} defaultValue="one">
          <Tabs.List render={r("Tabs.List", "div")} aria-label="Sections">
            <Tabs.Tab value="one" render={r("Tabs.Tab", "button")}>
              One
            </Tabs.Tab>
            <Tabs.Tab value="two">Two</Tabs.Tab>
            <Tabs.Indicator render={r("Tabs.Indicator", "span")} />
          </Tabs.List>
          <Tabs.Panel value="one" render={r("Tabs.Panel", "div")}>
            One panel
          </Tabs.Panel>
          <Tabs.Panel value="two">Two panel</Tabs.Panel>
        </Tabs.Root>
      </>
    ),
  },
  {
    name: "Checkbox, Switch, CheckboxGroup, RadioGroup, TextField",
    ui: (r) => (
      <>
        <label>
          <Checkbox render={r("Checkbox", "input")} /> Agree
        </label>
        <label>
          <Switch render={r("Switch", "input")} /> Wi-Fi
        </label>
        <CheckboxGroup.Root render={r("CheckboxGroup.Root", "fieldset")}>
          <CheckboxGroup.Label render={r("CheckboxGroup.Label", "legend")}>
            Toppings
          </CheckboxGroup.Label>
          <label>
            <CheckboxGroup.Parent values={["a", "b"]} render={r("CheckboxGroup.Parent", "input")} />{" "}
            All
          </label>
          <label>
            <CheckboxGroup.Item value="a" render={r("CheckboxGroup.Item", "input")} /> A
          </label>
          <label>
            <CheckboxGroup.Item value="b" /> B
          </label>
        </CheckboxGroup.Root>
        <RadioGroup.Root render={r("RadioGroup.Root", "fieldset")} defaultValue="a">
          <RadioGroup.Label render={r("RadioGroup.Label", "legend")}>Size</RadioGroup.Label>
          <label>
            <RadioGroup.Item value="a" render={r("RadioGroup.Item", "input")} /> A
          </label>
        </RadioGroup.Root>
        <TextField render={r("TextField", "input")} aria-label="Name" />
      </>
    ),
  },
  {
    name: "Form, Field",
    ui: (r) => (
      <Form.Root
        render={r("Form.Root", "form")}
        action={async () => {}}
        error="Try again"
        errors={{ email: "Invalid email" }}
      >
        <Form.Error render={r("Form.Error", "div")} />
        <Field.Root name="email" render={r("Field.Root", "div")}>
          <Field.Label render={r("Field.Label", "label")}>Email</Field.Label>
          <Field.Control render={r("Field.Control", "input")} />
          <Field.Description render={r("Field.Description", "p")}>Work email</Field.Description>
          <Field.Error render={r("Field.Error", "div")} />
        </Field.Root>
        <Form.Submit render={r("Form.Submit", "button")}>Send</Form.Submit>
      </Form.Root>
    ),
  },
  {
    name: "Avatar, Progress, Meter, Slider, NumberField, OTPField",
    ui: (r) => (
      <>
        <Avatar.Root render={r("Avatar.Root", "span")} alt="Ada">
          <Avatar.Image render={r("Avatar.Image", "img")} src="/a.png" />
          <Avatar.Fallback render={r("Avatar.Fallback", "span")}>AL</Avatar.Fallback>
        </Avatar.Root>
        <Progress.Root render={r("Progress.Root", "div")} value={60}>
          <Progress.Label render={r("Progress.Label", "span")}>Upload</Progress.Label>
          <Progress.Value render={r("Progress.Value", "span")} />
          <Progress.Track render={r("Progress.Track", "div")}>
            <Progress.Indicator render={r("Progress.Indicator", "span")} />
          </Progress.Track>
        </Progress.Root>
        <Meter.Root render={r("Meter.Root", "div")} value={40}>
          <Meter.Label render={r("Meter.Label", "span")}>Battery</Meter.Label>
          <Meter.Value render={r("Meter.Value", "span")} />
          <Meter.Track render={r("Meter.Track", "div")}>
            <Meter.Indicator render={r("Meter.Indicator", "span")} />
          </Meter.Track>
        </Meter.Root>
        <Slider.Root render={r("Slider.Root", "div")} defaultValue={30}>
          <Slider.Label render={r("Slider.Label", "label")}>Volume</Slider.Label>
          <Slider.Value render={r("Slider.Value", "span")} />
          <Slider.Track render={r("Slider.Track", "div")}>
            <Slider.Indicator render={r("Slider.Indicator", "span")} />
            <Slider.Thumb render={r("Slider.Thumb", "span")} />
          </Slider.Track>
        </Slider.Root>
        <NumberField.Root render={r("NumberField.Root", "div")} defaultValue={3}>
          <NumberField.Label render={r("NumberField.Label", "label")}>Count</NumberField.Label>
          <NumberField.Decrement render={r("NumberField.Decrement", "button")} />
          <NumberField.Input render={r("NumberField.Input", "input")} />
          <NumberField.Increment render={r("NumberField.Increment", "button")} />
        </NumberField.Root>
        <OTPField.Root render={r("OTPField.Root", "div")} length={2}>
          <OTPField.Input render={r("OTPField.Input", "input")} aria-label="Code" />
          <OTPField.Slot index={0} render={r("OTPField.Slot", "span")} />
          <OTPField.Slot index={1} />
        </OTPField.Root>
      </>
    ),
  },
  {
    name: "Popover, Tooltip, HoverCard",
    ui: (r) => (
      <>
        <Popover.Root defaultOpen>
          <Popover.Trigger render={r("Popover.Trigger", "button")}>Open</Popover.Trigger>
          <Popover.experimental_InterestTrigger
            render={r("Popover.experimental_InterestTrigger", "button")}
          >
            Preview
          </Popover.experimental_InterestTrigger>
          <Popover.Popup render={r("Popover.Popup", "dialog")}>
            <Popover.Title render={r("Popover.Title", "h2")}>Share</Popover.Title>
            <Popover.Description render={r("Popover.Description", "p")}>Link</Popover.Description>
            <Popover.Close render={r("Popover.Close", "button")}>Close</Popover.Close>
          </Popover.Popup>
        </Popover.Root>
        <Tooltip.Root>
          <Tooltip.Trigger render={r("Tooltip.Trigger", "button")}>Bold</Tooltip.Trigger>
          <Tooltip.Popup render={r("Tooltip.Popup", "div")}>
            Bold text
            <Tooltip.Arrow render={r("Tooltip.Arrow", "span")} />
          </Tooltip.Popup>
        </Tooltip.Root>
        <HoverCard.Root defaultOpen>
          <HoverCard.Trigger render={r("HoverCard.Trigger", "a")} href="#profile">
            Profile
          </HoverCard.Trigger>
          <HoverCard.Popup render={r("HoverCard.Popup", "div")}>Card</HoverCard.Popup>
        </HoverCard.Root>
      </>
    ),
  },
  {
    name: "Dialog",
    ui: (r) => (
      <Dialog.Root defaultOpen>
        <Dialog.Trigger render={r("Dialog.Trigger", "button")}>Edit</Dialog.Trigger>
        <Dialog.Popup render={r("Dialog.Popup", "dialog")}>
          <Dialog.Title render={r("Dialog.Title", "h2")}>Edit profile</Dialog.Title>
          <Dialog.Description render={r("Dialog.Description", "p")}>Name</Dialog.Description>
          <Dialog.Form render={r("Dialog.Form", "form")}>
            <Dialog.Close render={r("Dialog.Close", "button")}>Close</Dialog.Close>
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "AlertDialog",
    ui: (r) => (
      <AlertDialog.Root defaultOpen>
        <AlertDialog.Trigger render={r("AlertDialog.Trigger", "button")}>
          Delete
        </AlertDialog.Trigger>
        <AlertDialog.Popup render={r("AlertDialog.Popup", "dialog")}>
          <AlertDialog.Title render={r("AlertDialog.Title", "h2")}>Delete?</AlertDialog.Title>
          <AlertDialog.Description render={r("AlertDialog.Description", "p")}>
            Gone for good.
          </AlertDialog.Description>
          <AlertDialog.Form render={r("AlertDialog.Form", "form")}>
            <AlertDialog.Cancel render={r("AlertDialog.Cancel", "button")}>
              Cancel
            </AlertDialog.Cancel>
            <AlertDialog.Action render={r("AlertDialog.Action", "button")} action={() => {}}>
              Delete
            </AlertDialog.Action>
          </AlertDialog.Form>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    name: "Drawer",
    ui: (r) => (
      <Drawer.Root defaultOpen>
        <Drawer.Trigger render={r("Drawer.Trigger", "button")}>Filters</Drawer.Trigger>
        <Drawer.Popup render={r("Drawer.Popup", "dialog")}>
          <Drawer.Title render={r("Drawer.Title", "h2")}>Filters</Drawer.Title>
          <Drawer.Description render={r("Drawer.Description", "p")}>Narrow</Drawer.Description>
          <Drawer.Form render={r("Drawer.Form", "form")}>
            <Drawer.Close render={r("Drawer.Close", "button")}>Close</Drawer.Close>
          </Drawer.Form>
        </Drawer.Popup>
      </Drawer.Root>
    ),
  },
  {
    name: "Menu, Menubar",
    ui: (r) => (
      <>
        <Menu.Root defaultOpen>
          <Menu.Trigger render={r("Menu.Trigger", "button")}>Actions</Menu.Trigger>
          <Menu.Popup render={r("Menu.Popup", "div")} aria-label="Actions">
            <Menu.Item render={r("Menu.Item", "button")}>Open</Menu.Item>
            <Menu.CheckboxItem render={r("Menu.CheckboxItem", "button")}>Wrap</Menu.CheckboxItem>
            <Menu.Separator render={r("Menu.Separator", "hr")} />
            <Menu.RadioGroup render={r("Menu.RadioGroup", "div")} defaultValue="100">
              <Menu.GroupLabel render={r("Menu.GroupLabel", "div")}>Zoom</Menu.GroupLabel>
              <Menu.RadioItem value="100" render={r("Menu.RadioItem", "button")}>
                100%
              </Menu.RadioItem>
            </Menu.RadioGroup>
            <Menu.Group render={r("Menu.Group", "div")}>
              <Menu.Item>Archive</Menu.Item>
            </Menu.Group>
            <Menu.Root>
              <Menu.SubmenuTrigger render={r("Menu.SubmenuTrigger", "button")}>
                More
              </Menu.SubmenuTrigger>
              <Menu.Popup aria-label="More">
                <Menu.Item>Delete</Menu.Item>
              </Menu.Popup>
            </Menu.Root>
          </Menu.Popup>
        </Menu.Root>
        <Menu.Root>
          <Menu.ContextTrigger render={r("Menu.ContextTrigger", "div")}>Row</Menu.ContextTrigger>
          <Menu.Popup aria-label="Row">
            <Menu.Item>Rename</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
        <Menubar render={r("Menubar", "div")} aria-label="Application">
          <Menu.Root>
            <Menu.Trigger>File</Menu.Trigger>
            <Menu.Popup aria-label="File">
              <Menu.Item>New</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menubar>
      </>
    ),
  },
  {
    name: "NavigationMenu",
    ui: (r) => (
      <NavigationMenu.Root render={r("NavigationMenu.Root", "nav")} aria-label="Main">
        <NavigationMenu.List render={r("NavigationMenu.List", "ul")}>
          <NavigationMenu.Item render={r("NavigationMenu.Item", "li")} defaultOpen>
            <NavigationMenu.Trigger render={r("NavigationMenu.Trigger", "button")}>
              Products
            </NavigationMenu.Trigger>
            <NavigationMenu.Popup render={r("NavigationMenu.Popup", "div")}>
              <NavigationMenu.Link render={r("NavigationMenu.Link", "a")} href="#analytics">
                Analytics
              </NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
  },
  {
    name: "Select",
    ui: (r) => (
      <Select.Root render={r("Select.Root", "select")} defaultValue="a" aria-label="Fruit">
        <Select.Trigger render={r("Select.Trigger", "button")}>
          <Select.Value render={r("Select.Value", "selectedcontent")} />
        </Select.Trigger>
        <Select.Option value="a" render={r("Select.Option", "option")}>
          Apple
        </Select.Option>
        <Select.Separator render={r("Select.Separator", "hr")} />
        <Select.Group label="Berries" render={r("Select.Group", "optgroup")}>
          <Select.GroupLabel render={r("Select.GroupLabel", "legend")}>Berries</Select.GroupLabel>
          <Select.Option value="b">Blueberry</Select.Option>
        </Select.Group>
      </Select.Root>
    ),
  },
  {
    name: "Combobox (with options)",
    ui: (r) => (
      <Combobox.Root defaultOpen>
        <Combobox.Label render={r("Combobox.Label", "label")}>Country</Combobox.Label>
        <Combobox.Input render={r("Combobox.Input", "input")} />
        <Combobox.Trigger render={r("Combobox.Trigger", "button")} aria-label="Show" />
        <Combobox.Clear render={r("Combobox.Clear", "button")} aria-label="Clear" />
        <Combobox.Popup render={r("Combobox.Popup", "div")}>
          <Combobox.Status render={r("Combobox.Status", "div")} />
          <Combobox.List render={r("Combobox.List", "div")}>
            <Combobox.Option value="jp" render={r("Combobox.Option", "div")}>
              Japan
            </Combobox.Option>
            <Combobox.Group render={r("Combobox.Group", "div")}>
              <Combobox.GroupLabel render={r("Combobox.GroupLabel", "div")}>
                Europe
              </Combobox.GroupLabel>
              <Combobox.Option value="fr">France</Combobox.Option>
            </Combobox.Group>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    name: "Combobox (multiple, chips)",
    ui: (r) => (
      <Combobox.Root selectionMode="multiple" defaultValue={["jp"]} defaultOpen>
        <Combobox.Label>Countries</Combobox.Label>
        <Combobox.Chips render={r("Combobox.Chips", "div")}>
          <Combobox.Chip value="jp" render={r("Combobox.Chip", "div")}>
            Japan
            <Combobox.ChipRemove render={r("Combobox.ChipRemove", "button")} aria-label="Remove" />
          </Combobox.Chip>
          <Combobox.Input />
        </Combobox.Chips>
        <Combobox.Popup>
          <Combobox.List>
            <Combobox.Option value="jp">Japan</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    name: "Combobox (empty)",
    ui: (r) => (
      <Combobox.Root defaultOpen>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input />
        <Combobox.Popup>
          <Combobox.List />
          <Combobox.Empty render={r("Combobox.Empty", "div")}>No match</Combobox.Empty>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    name: "MultiSelect (with options)",
    ui: (r) => (
      <MultiSelect.Root defaultOpen>
        <MultiSelect.Label render={r("MultiSelect.Label", "label")}>Tags</MultiSelect.Label>
        <MultiSelect.Trigger render={r("MultiSelect.Trigger", "button")}>
          <MultiSelect.Value render={r("MultiSelect.Value", "span")} placeholder="None" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup render={r("MultiSelect.Popup", "div")}>
          <MultiSelect.Status render={r("MultiSelect.Status", "div")} />
          <MultiSelect.List render={r("MultiSelect.List", "div")}>
            <MultiSelect.Option value="a" render={r("MultiSelect.Option", "div")}>
              A
            </MultiSelect.Option>
            <MultiSelect.Group render={r("MultiSelect.Group", "div")}>
              <MultiSelect.GroupLabel render={r("MultiSelect.GroupLabel", "div")}>
                More
              </MultiSelect.GroupLabel>
              <MultiSelect.Option value="b">B</MultiSelect.Option>
            </MultiSelect.Group>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  {
    name: "MultiSelect (empty)",
    ui: (r) => (
      <MultiSelect.Root defaultOpen>
        <MultiSelect.Label>Tags</MultiSelect.Label>
        <MultiSelect.Trigger>
          <MultiSelect.Value placeholder="None" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List />
          <MultiSelect.Empty render={r("MultiSelect.Empty", "div")}>No tags</MultiSelect.Empty>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  {
    name: "Listbox (with options)",
    ui: (r) => (
      <Listbox.Root>
        <Listbox.Label render={r("Listbox.Label", "div")}>Tags</Listbox.Label>
        <Listbox.List render={r("Listbox.List", "div")}>
          <Listbox.Status render={r("Listbox.Status", "div")} />
          <Listbox.Option value="a" render={r("Listbox.Option", "div")}>
            A
          </Listbox.Option>
          <Listbox.Group render={r("Listbox.Group", "div")}>
            <Listbox.GroupLabel render={r("Listbox.GroupLabel", "div")}>Group</Listbox.GroupLabel>
            <Listbox.Option value="b">B</Listbox.Option>
          </Listbox.Group>
        </Listbox.List>
      </Listbox.Root>
    ),
  },
  {
    name: "TagGroup (with tags)",
    ui: (r) => (
      <TagGroup.Root removeAction={() => {}}>
        <TagGroup.Label render={r("TagGroup.Label", "div")}>Labels</TagGroup.Label>
        <TagGroup.List render={r("TagGroup.List", "ul")}>
          <TagGroup.Tag value="bug" render={r("TagGroup.Tag", "li")}>
            bug
            <TagGroup.Remove render={r("TagGroup.Remove", "button")} aria-label="Remove bug" />
          </TagGroup.Tag>
        </TagGroup.List>
      </TagGroup.Root>
    ),
  },
  {
    name: "TagGroup (empty)",
    ui: (r) => (
      <TagGroup.Root>
        <TagGroup.List />
        <TagGroup.Empty render={r("TagGroup.Empty", "div")}>No labels</TagGroup.Empty>
      </TagGroup.Root>
    ),
  },
  {
    name: "FileUpload",
    ui: (r) => (
      <FileUpload.Root uploadAction={(_file, details) => details.keepDraft()}>
        <FileUpload.DropZone render={r("FileUpload.DropZone", "div")}>
          <FileUpload.Trigger render={r("FileUpload.Trigger", "label")}>Choose</FileUpload.Trigger>
        </FileUpload.DropZone>
        <FileUpload.List render={r("FileUpload.List", "ul")}>
          {({ items }) =>
            items.map((item) => (
              <FileUpload.Item key={item.id} item={item} render={r("FileUpload.Item", "li")}>
                <FileUpload.Image render={r("FileUpload.Image", "img")} />
                <FileUpload.Retry render={r("FileUpload.Retry", "button")}>Again</FileUpload.Retry>
                <FileUpload.Remove render={r("FileUpload.Remove", "button")}>x</FileUpload.Remove>
              </FileUpload.Item>
            ))
          }
        </FileUpload.List>
      </FileUpload.Root>
    ),
    setup: pickPicture,
  },
  {
    name: "Tree (with items)",
    ui: (r) => (
      <Tree.Root defaultOpen={["src"]}>
        <Tree.Label render={r("Tree.Label", "div")}>Files</Tree.Label>
        <Tree.List render={r("Tree.List", "div")}>
          <Tree.Item value="src" branch render={r("Tree.Item", "div")}>
            <Tree.Row render={r("Tree.Row", "div")}>
              <Tree.Indicator render={r("Tree.Indicator", "span")} />
              src
            </Tree.Row>
            <Tree.Group render={r("Tree.Group", "div")}>
              <Tree.Status render={r("Tree.Status", "div")} />
              <Tree.Item value="src/a">
                <Tree.Row>a</Tree.Row>
              </Tree.Item>
            </Tree.Group>
          </Tree.Item>
        </Tree.List>
      </Tree.Root>
    ),
  },
  {
    name: "Tree (empty)",
    ui: (r) => (
      <Tree.Root>
        <Tree.Label>Files</Tree.Label>
        <Tree.List />
        <Tree.Empty render={r("Tree.Empty", "div")}>No files</Tree.Empty>
      </Tree.Root>
    ),
  },
  {
    name: "Grid (with rows)",
    ui: (r) => (
      <Grid.Root selectionMode="multiple">
        <Grid.Table render={r("Grid.Table", "table")}>
          <Grid.Caption render={r("Grid.Caption", "caption")}>Members</Grid.Caption>
          <Grid.Head render={r("Grid.Head", "thead")}>
            <Grid.Row render={r("Grid.Row", "tr")}>
              <Grid.ColumnHeader render={r("Grid.ColumnHeader", "th")}>
                <Grid.SelectAll render={r("Grid.SelectAll", "input")} aria-label="All" />
              </Grid.ColumnHeader>
              <Grid.ColumnHeader column="name">
                <Grid.SortTrigger render={r("Grid.SortTrigger", "button")}>Name</Grid.SortTrigger>
              </Grid.ColumnHeader>
            </Grid.Row>
          </Grid.Head>
          <Grid.Body render={r("Grid.Body", "tbody")}>
            <Grid.Status colSpan={2} render={r("Grid.Status", "tr")} />
            <Grid.Row value="a">
              <Grid.Cell render={r("Grid.Cell", "td")}>
                <Grid.SelectRow render={r("Grid.SelectRow", "input")} aria-label="Select A" />
              </Grid.Cell>
              <Grid.RowHeader render={r("Grid.RowHeader", "th")}>A</Grid.RowHeader>
            </Grid.Row>
          </Grid.Body>
          <Grid.Foot render={r("Grid.Foot", "tfoot")} />
        </Grid.Table>
      </Grid.Root>
    ),
  },
  {
    name: "Grid (empty)",
    ui: (r) => (
      <Grid.Root>
        <Grid.Table aria-label="Members">
          <Grid.Body />
        </Grid.Table>
        <Grid.Empty render={r("Grid.Empty", "div")}>No members</Grid.Empty>
      </Grid.Root>
    ),
  },
  ...(hasTemporal
    ? [
        {
          name: "Calendar",
          ui: (r) => (
            <Calendar.Root
              defaultValue="2027-01-15"
              locale="en-US"
              render={r("Calendar.Root", "div")}
            >
              <Calendar.Previous render={r("Calendar.Previous", "button")} />
              <Calendar.Heading render={r("Calendar.Heading", "div")} />
              <Calendar.Next render={r("Calendar.Next", "button")} />
              <Calendar.Grid render={r("Calendar.Grid", "table")}>
                <Calendar.Weekdays render={r("Calendar.Weekdays", "thead")} />
                <Calendar.Month render={r("Calendar.Month", "tbody")}>
                  <Calendar.Days>
                    {(date) => (
                      <Calendar.Day
                        date={date}
                        {...(date.day === 15 && { render: r("Calendar.Day", "td") })}
                      />
                    )}
                  </Calendar.Days>
                </Calendar.Month>
              </Calendar.Grid>
            </Calendar.Root>
          ),
        } satisfies SweepTree,
        {
          name: "DatePicker",
          ui: (r) => (
            <DatePicker.Root
              defaultValue="2027-01-15"
              locale="en-US"
              defaultOpen
              render={r("DatePicker.Root", "div")}
            >
              <DatePicker.Label render={r("DatePicker.Label", "label")}>Due</DatePicker.Label>
              <DatePicker.Input render={r("DatePicker.Input", "input")} />
              <DatePicker.Format render={r("DatePicker.Format", "span")} />
              <DatePicker.Value render={r("DatePicker.Value", "span")} />
              <DatePicker.Trigger render={r("DatePicker.Trigger", "button")}>
                Open
              </DatePicker.Trigger>
              <DatePicker.Popup render={r("DatePicker.Popup", "div")}>
                <DatePicker.Calendar render={r("DatePicker.Calendar", "div")}>
                  <Calendar.Heading />
                  <Calendar.Grid />
                </DatePicker.Calendar>
              </DatePicker.Popup>
            </DatePicker.Root>
          ),
        } satisfies SweepTree,
        {
          name: "DateField",
          ui: (r) => (
            <DateField.Root
              defaultValue="2027-01-15"
              locale="en-US"
              render={r("DateField.Root", "div")}
            >
              <DateField.Label render={r("DateField.Label", "label")}>Due</DateField.Label>
              <DateField.Input render={r("DateField.Input", "input")} />
              <DateField.Format render={r("DateField.Format", "span")} />
              <DateField.Value render={r("DateField.Value", "span")} />
            </DateField.Root>
          ),
        } satisfies SweepTree,
      ]
    : []),
  {
    name: "Listbox (empty)",
    ui: (r) => (
      <Listbox.Root>
        <Listbox.Label>Tags</Listbox.Label>
        <Listbox.List />
        <Listbox.Empty render={r("Listbox.Empty", "div")}>No tags</Listbox.Empty>
      </Listbox.Root>
    ),
  },
  {
    name: "Toast",
    ui: (r) => (
      <Toast.Viewport render={r("Toast.Viewport", "section")} manager={manager}>
        {({ toasts }) =>
          toasts.map((t) => (
            <Toast.Root key={t.id} toast={t} render={r("Toast.Root", "div")}>
              <Toast.Title render={r("Toast.Title", "div")} />
              <Toast.Description render={r("Toast.Description", "p")} />
              <Toast.Action render={r("Toast.Action", "button")} />
              <Toast.Close render={r("Toast.Close", "button")} aria-label="Close">
                ×
              </Toast.Close>
            </Toast.Root>
          ))
        }
      </Toast.Viewport>
    ),
    setup: async () => {
      await act(async () => {
        manager({
          title: "Archived",
          description: "1 item",
          duration: null,
          action: { label: "Undo", action: () => {} },
        });
        await Promise.resolve();
      });
    },
  },
];

/** The parts every tree rendered, filled by the rows. */
const swept = new Set<string>();

describe("every part with render, under a render element that merges refs old-style (#243)", () => {
  it.each(TREES.map((tree) => [tree.name, tree] as const))("%s", async (_name, tree) => {
    manager = createToastManager();
    oldStyleNodes.clear();
    const error = vi.spyOn(console, "error");
    const warn = vi.spyOn(console, "warn");
    const listeners = trackListeners();
    const ui = (n: number) => (
      <>
        {tree.ui((part, tag, props) => (
          <OldStyleRef part={part} tag={tag} data-n={n} {...props} />
        ))}
      </>
    );
    const result = render(ui(0));
    await tree.setup?.();
    await flushTasks(2);
    const afterMount = listeners.count();
    const perNode = new Map(
      [...oldStyleNodes].map(([part, node]) => [part, listeners.count(node)]),
    );
    for (let n = 1; n <= 3; n++) {
      result.rerender(ui(n));
      await flushTasks(2);
    }
    for (const [part, node] of oldStyleNodes) {
      expect.soft(node.isConnected, `${part} still mounted`).toBe(true);
      expect.soft(sawNull.has(node), `${part} was re-attached through null`).toBe(true);
      expect.soft(listeners.count(node), `${part} listeners`).toBe(perNode.get(part));
      swept.add(part);
    }
    // jsdom does not know <selectedcontent> (the Select.Value row's tag); nothing else may warn.
    const errors = error.mock.calls.filter(
      ([message, tag]) =>
        !(String(message).startsWith("The tag <%s>") && tag === "selectedcontent"),
    );
    expect(errors).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    expect(listeners.count()).toBe(afterMount);
  });

  it("the trees cover every part that accepts render", () => {
    // The date components need `Temporal`, which Node 24 has not.
    const expected = Object.keys(RENDER_PARTS).filter(
      (part) => hasTemporal || !/^(Calendar|DateField|DatePicker)\./.test(part),
    );
    expect([...swept].sort()).toEqual(expected.sort());
  });
});
// ---------------------------------------------------------------------------------------------
// #255: an unavailable part runs no click handler (conventions 3.6.2).

/** How the part is disabled: its own prop, its owner's, or its `render` element's `disabled`. */
type Source = "prop" | "owner" | "element";
/** The element: none (the handlers as pass-through props), a host element, a link, a component. */
type ElementForm = "none" | "host" | "link" | "component";
/** A part disabled only through its owner (no `disabled` prop of its own). */
type OwnedPart = "Accordion.Trigger" | "Collapsible.Trigger" | "Combobox.ChipRemove" | "Tree.Row";

let calls: string[] = [];
const handlers = () => ({
  onClick: () => calls.push("click"),
  onClickCapture: () => calls.push("clickCapture"),
  onPointerDown: () => calls.push("pointerdown"),
  onKeyDown: () => calls.push("keydown"),
});

/** A component `render` element: spreads every prop it receives onto a host `tag`. */
function Spread({
  tag = "button",
  ...props
}: { tag?: string } & Record<string, unknown>): ReactNode {
  return createElement(tag, props);
}

interface UnavailableArgs {
  /** The part's `render` (`undefined` for the default element). */
  readonly render: ReactElement<Record<never, never>> | undefined;
  /** Spread onto the part: the marker and the handlers when there is no `render` element. */
  readonly pass: Record<string, unknown>;
  /** The part's own `disabled` prop. */
  readonly disabled: boolean;
  /** The owner's `disabled` (a Root, an Item). */
  readonly owner: boolean;
  /** Wired to whatever the part dispatches; it must not be called. */
  readonly action: () => undefined;
}

interface UnavailableRow {
  readonly part: DisabledPart | OwnedPart;
  /** The context in the test name ("in a Toolbar", "JS-free"). */
  readonly context?: string;
  /** The default element's tag; only a `button` row also takes a host link. */
  readonly tag?: "button" | "summary" | "div";
  readonly sources: readonly Source[];
  readonly ui: (args: UnavailableArgs) => ReactNode;
  readonly setup?: (args: UnavailableArgs) => Promise<void>;
}

const formsFor = (tag: string): readonly ElementForm[] =>
  tag === "button" ? ["none", "host", "link", "component"] : ["none", "host", "component"];

/** The marker every row finds the element by, and the handlers that must or must not run. */
function marked(source: Source): Record<string, unknown> {
  return { "data-p": "", ...handlers(), ...(source === "element" && { disabled: true }) };
}

function elementFor(
  form: ElementForm,
  tag: string,
  source: Source,
): ReactElement<Record<never, never>> | undefined {
  const props = marked(source);
  if (form === "host") return createElement(tag, props);
  if (form === "link") return createElement("a", { href: "#elsewhere", ...props });
  if (form === "component") return <Spread tag={tag} {...props} />;
  return undefined;
}

const inMenu = (node: ReactNode) => (
  <Menu.Root defaultOpen>
    <Menu.Trigger>Actions</Menu.Trigger>
    <Menu.Popup aria-label="Actions">{node}</Menu.Popup>
  </Menu.Root>
);
const inToolbar = (node: ReactNode) => <Toolbar.Root aria-label="Format">{node}</Toolbar.Root>;
const toastUi = (part: () => ReactNode) => (
  <Toast.Viewport manager={manager}>
    {({ toasts }) =>
      toasts.map((t) => (
        <Toast.Root key={t.id} toast={t}>
          {part()}
        </Toast.Root>
      ))
    }
  </Toast.Viewport>
);
const addToast = async (args: UnavailableArgs) => {
  await act(async () => {
    manager({ title: "Archived", duration: null, action: { label: "Undo", action: args.action } });
    await Promise.resolve();
  });
};

/** A file's Remove or Retry. The Root is disabled once the file is there: before, it takes none. */
function FileButton({ part: Part, a }: { part: typeof FileUpload.Remove; a: UnavailableArgs }) {
  const [added, setAdded] = useState(false);
  const fails = Part === FileUpload.Retry;
  return (
    <FileUpload.Root
      disabled={a.owner && added}
      uploadAction={(_file, details) => {
        if (added) return a.action();
        setAdded(true);
        if (fails) details.keepDraft();
      }}
      removeAction={a.action}
    >
      <FileUpload.Trigger>Choose</FileUpload.Trigger>
      <FileUpload.List>
        {({ items }) =>
          items.map((item) => (
            <FileUpload.Item key={item.id} item={item}>
              <Part aria-label="Act" disabled={a.disabled} render={a.render} {...a.pass} />
            </FileUpload.Item>
          ))
        }
      </FileUpload.List>
    </FileUpload.Root>
  );
}

const dialogTrigger = (mode: "library" | "js-free") => (a: UnavailableArgs) => (
  <Dialog.Root {...(mode === "library" && { openChangeAction: a.action })}>
    <Dialog.Trigger disabled={a.disabled} render={a.render} {...a.pass}>
      Edit
    </Dialog.Trigger>
    <Dialog.Popup aria-label="Edit">Form</Dialog.Popup>
  </Dialog.Root>
);
const popoverTrigger = (mode: "library" | "js-free") => (a: UnavailableArgs) => (
  <Popover.Root {...(mode === "library" && { openChangeAction: a.action })}>
    <Popover.Trigger disabled={a.disabled} render={a.render} {...a.pass}>
      Share
    </Popover.Trigger>
    <Popover.Popup aria-label="Share">Link</Popover.Popup>
  </Popover.Root>
);
const datePickerTrigger = (a: UnavailableArgs) => (
  <DatePicker.Root locale="en-US" openChangeAction={a.action}>
    <DatePicker.Input aria-label="Due" />
    <DatePicker.Trigger disabled={a.disabled} render={a.render} {...a.pass}>
      Choose
    </DatePicker.Trigger>
    <DatePicker.Popup aria-label="Due">Calendar</DatePicker.Popup>
  </DatePicker.Root>
);
const menuTrigger = (a: UnavailableArgs) => (
  <Menu.Root openChangeAction={a.action}>
    <Menu.Trigger disabled={a.disabled} render={a.render} {...a.pass}>
      File
    </Menu.Trigger>
    <Menu.Popup aria-label="File">
      <Menu.Item>New</Menu.Item>
    </Menu.Popup>
  </Menu.Root>
);
const accordion = (mode: "library" | "js-free", owner: "item" | "root") => (a: UnavailableArgs) => (
  <Accordion.Root
    disabled={owner === "root" && a.owner}
    {...(mode === "library" && { valueChangeAction: a.action })}
  >
    <Accordion.Item value="a" disabled={owner === "item" && a.owner}>
      <Accordion.Trigger render={a.render} {...a.pass}>
        Shipping
      </Accordion.Trigger>
      <Accordion.Panel>Panel</Accordion.Panel>
    </Accordion.Item>
  </Accordion.Root>
);
const collapsible = (mode: "library" | "js-free") => (a: UnavailableArgs) => (
  <Collapsible.Root disabled={a.owner} {...(mode === "library" && { openChangeAction: a.action })}>
    <Collapsible.Trigger render={a.render} {...a.pass}>
      More
    </Collapsible.Trigger>
    <Collapsible.Panel>Panel</Collapsible.Panel>
  </Collapsible.Root>
);
const navigationTrigger = (mode: "library" | "js-free") => (a: UnavailableArgs) => (
  <NavigationMenu.Root aria-label="Main">
    <NavigationMenu.List>
      <NavigationMenu.Item {...(mode === "library" && { openChangeAction: a.action })}>
        <NavigationMenu.Trigger disabled={a.disabled} render={a.render} {...a.pass}>
          Products
        </NavigationMenu.Trigger>
        <NavigationMenu.Popup>Links</NavigationMenu.Popup>
      </NavigationMenu.Item>
    </NavigationMenu.List>
  </NavigationMenu.Root>
);
const dialogClose = (mode: "library" | "js-free") => (a: UnavailableArgs) => (
  <Dialog.Root {...(mode === "library" && { defaultOpen: true, openChangeAction: a.action })}>
    <Dialog.Popup aria-label="Edit">
      <Dialog.Close disabled={a.disabled} render={a.render} {...a.pass}>
        Close
      </Dialog.Close>
    </Dialog.Popup>
  </Dialog.Root>
);
const popoverClose = (mode: "library" | "js-free") => (a: UnavailableArgs) => (
  <Popover.Root {...(mode === "library" && { defaultOpen: true, openChangeAction: a.action })}>
    <Popover.Trigger>Share</Popover.Trigger>
    <Popover.Popup aria-label="Share">
      <Popover.Close disabled={a.disabled} render={a.render} {...a.pass}>
        Close
      </Popover.Close>
    </Popover.Popup>
  </Popover.Root>
);
const alertDialog = (part: (a: UnavailableArgs) => ReactNode) => (a: UnavailableArgs) => (
  <AlertDialog.Root defaultOpen openChangeAction={a.action}>
    <AlertDialog.Popup>
      <AlertDialog.Title>Delete?</AlertDialog.Title>
      {part(a)}
    </AlertDialog.Popup>
  </AlertDialog.Root>
);
const numberField = (Step: typeof NumberField.Increment) => (a: UnavailableArgs) => (
  <NumberField.Root defaultValue={5} disabled={a.owner} valueChangeAction={a.action}>
    <NumberField.Label>Count</NumberField.Label>
    <NumberField.Input />
    <Step disabled={a.disabled} render={a.render} {...a.pass} />
  </NumberField.Root>
);

const tree = (a: UnavailableArgs, owner: "item" | "root") => (
  <Tree.Root
    selectionMode="single"
    disabled={owner === "root" && a.owner}
    valueChangeAction={a.action}
    openChangeAction={a.action}
  >
    <Tree.Label>Files</Tree.Label>
    <Tree.List>
      <Tree.Item value="a" branch disabled={owner === "item" && a.owner}>
        <Tree.Row render={a.render} {...a.pass}>
          A
        </Tree.Row>
      </Tree.Item>
    </Tree.List>
  </Tree.Root>
);

const OWN = ["prop", "element"] as const;
const ALL = ["prop", "owner", "element"] as const;

/** Every part that can be unavailable, in each context that changes its branch. */
const UNAVAILABLE_ROWS: readonly UnavailableRow[] = [
  {
    part: "Button",
    sources: OWN,
    ui: (a) => (
      <Button disabled={a.disabled} action={a.action} render={a.render} {...a.pass}>
        Save
      </Button>
    ),
  },
  {
    part: "Button",
    context: "focusableWhenDisabled",
    sources: OWN,
    ui: (a) => (
      <Button
        disabled={a.disabled}
        focusableWhenDisabled
        action={a.action}
        render={a.render}
        {...a.pass}
      >
        Save
      </Button>
    ),
  },
  {
    part: "Button",
    context: "in a Toolbar",
    sources: OWN,
    ui: (a) =>
      inToolbar(
        <Button disabled={a.disabled} action={a.action} render={a.render} {...a.pass}>
          Save
        </Button>,
      ),
  },
  {
    part: "Button",
    context: 'type="submit"',
    sources: OWN,
    ui: (a) => (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          a.action();
        }}
      >
        <Button type="submit" disabled={a.disabled} render={a.render} {...a.pass}>
          Send
        </Button>
      </form>
    ),
  },
  {
    part: "Toggle",
    sources: OWN,
    ui: (a) => (
      <Toggle disabled={a.disabled} pressedChangeAction={a.action} render={a.render} {...a.pass}>
        Bold
      </Toggle>
    ),
  },
  {
    part: "Toggle",
    context: "in a Toolbar",
    sources: OWN,
    ui: (a) =>
      inToolbar(
        <Toggle disabled={a.disabled} pressedChangeAction={a.action} render={a.render} {...a.pass}>
          Bold
        </Toggle>,
      ),
  },
  ...(["", "in a Toolbar"] as const).map((context): UnavailableRow => ({
    part: "ToggleGroup.Item",
    context,
    sources: ALL,
    ui: (a) => {
      const group = (
        <ToggleGroup.Root aria-label="Align" disabled={a.owner} valueChangeAction={a.action}>
          <ToggleGroup.Item value="left" disabled={a.disabled} render={a.render} {...a.pass}>
            Left
          </ToggleGroup.Item>
          <ToggleGroup.Item value="right">Right</ToggleGroup.Item>
        </ToggleGroup.Root>
      );
      return context === "" ? group : inToolbar(group);
    },
  })),
  {
    part: "Tabs.Tab",
    sources: ALL,
    ui: (a) => (
      <Tabs.Root defaultValue="b" disabled={a.owner} valueChangeAction={a.action}>
        <Tabs.List aria-label="Sections">
          <Tabs.Tab value="a" disabled={a.disabled} render={a.render} {...a.pass}>
            A
          </Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
      </Tabs.Root>
    ),
  },
  {
    part: "Accordion.Trigger",
    tag: "summary",
    sources: ["owner"],
    ui: accordion("library", "item"),
  },
  {
    part: "Accordion.Trigger",
    context: "JS-free",
    tag: "summary",
    sources: ["owner"],
    ui: accordion("js-free", "item"),
  },
  {
    part: "Accordion.Trigger",
    context: "Root disabled",
    tag: "summary",
    sources: ["owner"],
    ui: accordion("library", "root"),
  },
  { part: "Collapsible.Trigger", tag: "summary", sources: ["owner"], ui: collapsible("library") },
  {
    part: "Collapsible.Trigger",
    context: "JS-free",
    tag: "summary",
    sources: ["owner"],
    ui: collapsible("js-free"),
  },
  { part: "Menu.Trigger", sources: OWN, ui: menuTrigger },
  {
    part: "Menu.Trigger",
    context: "in a Menubar",
    sources: OWN,
    ui: (a) => <Menubar aria-label="Main">{menuTrigger(a)}</Menubar>,
  },
  {
    part: "Menu.Trigger",
    context: "in a Toolbar",
    sources: OWN,
    ui: (a) => inToolbar(menuTrigger(a)),
  },
  {
    part: "Menu.Item",
    sources: OWN,
    ui: (a) =>
      inMenu(
        <Menu.Item disabled={a.disabled} action={a.action} render={a.render} {...a.pass}>
          Archive
        </Menu.Item>,
      ),
  },
  {
    part: "Menu.CheckboxItem",
    sources: OWN,
    ui: (a) =>
      inMenu(
        <Menu.CheckboxItem
          disabled={a.disabled}
          checkedChangeAction={a.action}
          render={a.render}
          {...a.pass}
        >
          Wrap
        </Menu.CheckboxItem>,
      ),
  },
  {
    part: "Menu.RadioItem",
    sources: OWN,
    ui: (a) =>
      inMenu(
        <Menu.RadioGroup valueChangeAction={a.action}>
          <Menu.RadioItem value="a" disabled={a.disabled} render={a.render} {...a.pass}>
            A
          </Menu.RadioItem>
        </Menu.RadioGroup>,
      ),
  },
  {
    part: "Menu.SubmenuTrigger",
    sources: OWN,
    ui: (a) =>
      inMenu(
        <Menu.Root openChangeAction={a.action}>
          <Menu.SubmenuTrigger disabled={a.disabled} render={a.render} {...a.pass}>
            More
          </Menu.SubmenuTrigger>
          <Menu.Popup aria-label="More">
            <Menu.Item>Inner</Menu.Item>
          </Menu.Popup>
        </Menu.Root>,
      ),
  },
  { part: "Dialog.Trigger", sources: OWN, ui: dialogTrigger("library") },
  { part: "Dialog.Trigger", context: "JS-free", sources: OWN, ui: dialogTrigger("js-free") },
  {
    part: "Dialog.Trigger",
    context: "in a Toolbar",
    sources: OWN,
    ui: (a) => inToolbar(dialogTrigger("library")(a)),
  },
  {
    part: "Dialog.Trigger",
    context: "JS-free, in a Toolbar",
    sources: OWN,
    ui: (a) => inToolbar(dialogTrigger("js-free")(a)),
  },
  {
    part: "AlertDialog.Trigger",
    sources: OWN,
    ui: (a) => (
      <AlertDialog.Root openChangeAction={a.action}>
        <AlertDialog.Trigger disabled={a.disabled} render={a.render} {...a.pass}>
          Delete
        </AlertDialog.Trigger>
        <AlertDialog.Popup>
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    part: "Drawer.Trigger",
    sources: OWN,
    ui: (a) => (
      <Drawer.Root openChangeAction={a.action}>
        <Drawer.Trigger disabled={a.disabled} render={a.render} {...a.pass}>
          Cart
        </Drawer.Trigger>
        <Drawer.Popup aria-label="Cart">
          <Drawer.Close>Close</Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    ),
  },
  { part: "Dialog.Close", sources: OWN, ui: dialogClose("library") },
  { part: "Dialog.Close", context: "JS-free", sources: OWN, ui: dialogClose("js-free") },
  {
    part: "Drawer.Close",
    sources: OWN,
    ui: (a) => (
      <Drawer.Root defaultOpen openChangeAction={a.action}>
        <Drawer.Popup aria-label="Cart">
          <Drawer.Close disabled={a.disabled} render={a.render} {...a.pass}>
            Close
          </Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    ),
  },
  {
    part: "AlertDialog.Cancel",
    sources: OWN,
    ui: alertDialog((a) => (
      <AlertDialog.Cancel disabled={a.disabled} render={a.render} {...a.pass}>
        Cancel
      </AlertDialog.Cancel>
    )),
  },
  {
    part: "AlertDialog.Action",
    sources: OWN,
    ui: alertDialog((a) => (
      <>
        <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
        <AlertDialog.Action disabled={a.disabled} action={a.action} render={a.render} {...a.pass}>
          Delete
        </AlertDialog.Action>
      </>
    )),
  },
  { part: "Popover.Trigger", sources: OWN, ui: popoverTrigger("library") },
  ...(hasTemporal
    ? [{ part: "DatePicker.Trigger", sources: OWN, ui: datePickerTrigger } as const]
    : []),
  { part: "Popover.Trigger", context: "JS-free", sources: OWN, ui: popoverTrigger("js-free") },
  {
    part: "Popover.Trigger",
    context: "in a Toolbar",
    sources: OWN,
    ui: (a) => inToolbar(popoverTrigger("library")(a)),
  },
  { part: "Popover.Close", sources: OWN, ui: popoverClose("library") },
  { part: "Popover.Close", context: "JS-free", sources: OWN, ui: popoverClose("js-free") },
  { part: "NavigationMenu.Trigger", sources: OWN, ui: navigationTrigger("library") },
  {
    part: "NavigationMenu.Trigger",
    context: "JS-free",
    sources: OWN,
    ui: navigationTrigger("js-free"),
  },
  {
    part: "Combobox.Trigger",
    sources: ALL,
    ui: (a) => (
      <Combobox.Root disabled={a.owner} openChangeAction={a.action}>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input />
        <Combobox.Trigger aria-label="Show" disabled={a.disabled} render={a.render} {...a.pass} />
        <Combobox.Popup>
          <Combobox.List>
            <Combobox.Option value="jp">Japan</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    part: "Combobox.Clear",
    sources: ALL,
    ui: (a) => (
      <Combobox.Root defaultValue="jp" disabled={a.owner} valueChangeAction={a.action}>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input />
        <Combobox.Clear aria-label="Clear" disabled={a.disabled} render={a.render} {...a.pass} />
        <Combobox.Popup>
          <Combobox.List>
            <Combobox.Option value="jp">Japan</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    part: "TagGroup.Remove",
    sources: ALL,
    ui: (a) => (
      <TagGroup.Root disabled={a.owner} removeAction={a.action}>
        <TagGroup.List>
          <TagGroup.Tag value="bug">
            bug
            <TagGroup.Remove
              aria-label="Remove bug"
              disabled={a.disabled}
              render={a.render}
              {...a.pass}
            />
          </TagGroup.Tag>
        </TagGroup.List>
      </TagGroup.Root>
    ),
  },
  {
    part: "TagGroup.Remove",
    context: "in a disabled Tag",
    sources: ["owner"],
    ui: (a) => (
      <TagGroup.Root removeAction={a.action}>
        <TagGroup.List>
          <TagGroup.Tag value="bug" disabled={a.owner}>
            bug
            <TagGroup.Remove aria-label="Remove bug" render={a.render} {...a.pass} />
          </TagGroup.Tag>
        </TagGroup.List>
      </TagGroup.Root>
    ),
  },
  {
    part: "FileUpload.Remove",
    sources: ALL,
    ui: (a) => <FileButton part={FileUpload.Remove} a={a} />,
    setup: pickPicture,
  },
  {
    part: "FileUpload.Retry",
    sources: ALL,
    ui: (a) => <FileButton part={FileUpload.Retry} a={a} />,
    setup: pickPicture,
  },
  {
    part: "Combobox.ChipRemove",
    sources: ["owner", "element"],
    ui: (a) => (
      <Combobox.Root
        selectionMode="multiple"
        defaultValue={["jp"]}
        disabled={a.owner}
        valueChangeAction={a.action}
      >
        <Combobox.Label>Countries</Combobox.Label>
        <Combobox.Chips>
          <Combobox.Chip value="jp">
            Japan
            <Combobox.ChipRemove aria-label="Remove" render={a.render} {...a.pass} />
          </Combobox.Chip>
          <Combobox.Input />
        </Combobox.Chips>
        <Combobox.Popup>
          <Combobox.List>
            <Combobox.Option value="jp">Japan</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    part: "Combobox.Option",
    tag: "div",
    sources: OWN,
    ui: (a) => (
      <Combobox.Root defaultOpen valueChangeAction={a.action}>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input />
        <Combobox.Popup>
          <Combobox.List>
            <Combobox.Option value="jp" disabled={a.disabled} render={a.render} {...a.pass}>
              Japan
            </Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    part: "MultiSelect.Trigger",
    sources: ALL,
    ui: (a) => (
      <MultiSelect.Root disabled={a.owner} openChangeAction={a.action}>
        <MultiSelect.Label>Tags</MultiSelect.Label>
        <MultiSelect.Trigger disabled={a.disabled} render={a.render} {...a.pass}>
          <MultiSelect.Value placeholder="None" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List>
            <MultiSelect.Option value="a">A</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  ...(hasTemporal
    ? ([
        {
          part: "Calendar.Previous",
          sources: OWN,
          ui: (a) => (
            <Calendar.Root defaultMonth="2027-01" locale="en-US" onMonthChange={a.action}>
              <Calendar.Previous disabled={a.disabled} render={a.render} {...a.pass} />
            </Calendar.Root>
          ),
        },
        {
          part: "Calendar.Next",
          sources: OWN,
          ui: (a) => (
            <Calendar.Root defaultMonth="2027-01" locale="en-US" onMonthChange={a.action}>
              <Calendar.Next disabled={a.disabled} render={a.render} {...a.pass} />
            </Calendar.Root>
          ),
        },
      ] satisfies readonly UnavailableRow[])
    : []),
  {
    part: "Listbox.Option",
    tag: "div",
    sources: ALL,
    ui: (a) => (
      <Listbox.Root disabled={a.owner} valueChangeAction={a.action}>
        <Listbox.Label>Tags</Listbox.Label>
        <Listbox.List>
          <Listbox.Option value="a" disabled={a.disabled} render={a.render} {...a.pass}>
            A
          </Listbox.Option>
        </Listbox.List>
      </Listbox.Root>
    ),
  },
  {
    part: "Tree.Row",
    context: "Item disabled",
    tag: "div",
    sources: ["owner", "element"],
    ui: (a) => tree(a, "item"),
  },
  {
    part: "Tree.Row",
    context: "Root disabled",
    tag: "div",
    sources: ["owner"],
    ui: (a) => tree(a, "root"),
  },
  {
    part: "Grid.SortTrigger",
    sources: ALL,
    ui: (a) => (
      <Grid.Root disabled={a.owner} sortChangeAction={a.action}>
        <Grid.Table aria-label="Members">
          <Grid.Head>
            <Grid.Row>
              <Grid.ColumnHeader column="name">
                <Grid.SortTrigger disabled={a.disabled} render={a.render} {...a.pass}>
                  Name
                </Grid.SortTrigger>
              </Grid.ColumnHeader>
            </Grid.Row>
          </Grid.Head>
        </Grid.Table>
      </Grid.Root>
    ),
  },
  {
    part: "MultiSelect.Option",
    tag: "div",
    sources: OWN,
    ui: (a) => (
      <MultiSelect.Root defaultOpen valueChangeAction={a.action}>
        <MultiSelect.Label>Tags</MultiSelect.Label>
        <MultiSelect.Trigger>
          <MultiSelect.Value placeholder="None" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List>
            <MultiSelect.Option value="a" disabled={a.disabled} render={a.render} {...a.pass}>
              A
            </MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  { part: "NumberField.Increment", sources: ALL, ui: numberField(NumberField.Increment) },
  { part: "NumberField.Decrement", sources: ALL, ui: numberField(NumberField.Decrement) },
  {
    part: "Form.Submit",
    sources: OWN,
    ui: (a) => (
      <Form.Root action={a.action}>
        <Form.Submit disabled={a.disabled} render={a.render} {...a.pass}>
          Send
        </Form.Submit>
      </Form.Root>
    ),
  },
  {
    part: "Toast.Action",
    sources: OWN,
    ui: (a) =>
      toastUi(() => (
        <Toast.Action disabled={a.disabled} action={a.action} render={a.render} {...a.pass} />
      )),
    setup: addToast,
  },
  {
    part: "Toast.Close",
    sources: OWN,
    ui: (a) =>
      toastUi(() => (
        <Toast.Close aria-label="Close" disabled={a.disabled} render={a.render} {...a.pass} />
      )),
    setup: addToast,
  },
];

/**
 * Every part with `disabled`: swept by a row above, or why not. A new part with a `disabled`
 * prop fails the type check until it is listed here.
 */
const UNAVAILABLE_PARTS: Record<DisabledPart, "row" | { readonly exempt: string }> = {
  "Accordion.Root": { exempt: "owner: the Accordion.Trigger rows (Root disabled)" },
  "Accordion.Item": { exempt: "owner: the Accordion.Trigger rows" },
  "AlertDialog.Trigger": "row",
  "AlertDialog.Cancel": "row",
  "AlertDialog.Action": "row",
  Button: "row",
  "Calendar.Root": { exempt: "owner: the days; the month buttons stay on" },
  "Calendar.Previous": "row",
  "Calendar.Next": "row",
  "DateField.Root": { exempt: "native input" },
  "DatePicker.Root": { exempt: "native input; the Trigger: date-picker.test.tsx" },
  "DatePicker.Trigger": "row",
  "Calendar.Day": { exempt: "a <td>: no element form that a click activates; calendar.test.tsx" },
  Checkbox: { exempt: "native input: always natively disabled" },
  "CheckboxGroup.Root": { exempt: "native inputs" },
  "CheckboxGroup.Item": { exempt: "native input" },
  "CheckboxGroup.Parent": { exempt: "native input" },
  "Collapsible.Root": { exempt: "owner: the Collapsible.Trigger rows" },
  "Combobox.Root": { exempt: "owner: the Trigger, Clear and ChipRemove rows" },
  "Combobox.Trigger": "row",
  "Combobox.Clear": "row",
  "Combobox.Option": "row",
  "Dialog.Trigger": "row",
  "Dialog.Close": "row",
  "Drawer.Trigger": "row",
  "Drawer.Close": "row",
  "Field.Root": { exempt: "owner of native controls" },
  "Form.Submit": "row",
  "HoverCard.Root": { exempt: "turns the overlay off; the element is the consumer's (asserted)" },
  "Menu.Trigger": "row",
  "Menu.Item": "row",
  "Menu.CheckboxItem": "row",
  "Menu.RadioItem": "row",
  "Menu.SubmenuTrigger": "row",
  "Menu.ContextTrigger": { exempt: "the browser's context menu shows (asserted)" },
  "MultiSelect.Root": { exempt: "owner: the MultiSelect.Trigger rows" },
  "MultiSelect.Trigger": "row",
  "MultiSelect.Option": "row",
  "Listbox.Root": { exempt: "owner: the Listbox.Option rows (Root disabled)" },
  "Listbox.Option": "row",
  "TagGroup.Root": { exempt: "owner: the TagGroup.Remove rows (Root disabled)" },
  "TagGroup.Tag": {
    exempt: "owner: the TagGroup.Remove row in a disabled Tag; the <li> acts on no click",
  },
  "TagGroup.Remove": "row",
  "FileUpload.Root": { exempt: "owner: the Remove and Retry rows; the Trigger has a native input" },
  "FileUpload.Remove": "row",
  "FileUpload.Retry": "row",
  "Tree.Root": { exempt: "owner: the Tree.Row rows (Root disabled)" },
  "Grid.Root": { exempt: "owner: the Grid.SortTrigger rows (Root disabled)" },
  "Grid.SortTrigger": "row",
  "Grid.Row": { exempt: "a <tr>: no element form that a click activates; picks are grid.test.tsx" },
  "Tree.Item": { exempt: "owner: the Tree.Row rows (Item disabled)" },
  "NavigationMenu.Trigger": "row",
  "NumberField.Root": { exempt: "owner: the Increment and Decrement rows" },
  "NumberField.Increment": "row",
  "NumberField.Decrement": "row",
  "Popover.Trigger": "row",
  "Popover.Close": "row",
  "RadioGroup.Root": { exempt: "native inputs" },
  "RadioGroup.Item": { exempt: "native input" },
  "Select.Root": { exempt: "native select" },
  "Select.Option": { exempt: "native option" },
  "Slider.Root": { exempt: "native range inputs; the Track handles pointers, not clicks" },
  Switch: { exempt: "native input" },
  "Tabs.Root": { exempt: "owner: the Tabs.Tab rows" },
  "Tabs.Tab": "row",
  TextField: { exempt: "native input" },
  "Toast.Action": "row",
  "Toast.Close": "row",
  Toggle: "row",
  "ToggleGroup.Root": { exempt: "owner: the ToggleGroup.Item rows" },
  "ToggleGroup.Item": "row",
  "Tooltip.Root": { exempt: "turns the overlay off; the element is the consumer's (asserted)" },
  "Tooltip.Trigger": { exempt: "a native pass-through `disabled`; the element is the consumer's" },
  "Field.Control": { exempt: "native control" },
  "OTPField.Root": { exempt: "native inputs" },
  "Select.Trigger": { exempt: "the native <select>'s button" },
  "Select.Group": { exempt: "native optgroup" },
};

const unavailableCases = UNAVAILABLE_ROWS.flatMap((row) =>
  formsFor(row.tag ?? "button").flatMap((form) =>
    row.sources
      .filter((source) => source !== "element" || form !== "none")
      .map((source) => {
        const name = `${row.part}${row.context ? ` (${row.context})` : ""}, ${form}, ${source}`;
        return [name, row, form, source] as const;
      }),
  ),
);

/** Renders a row's part disabled by `source` in element `form`; returns its element. */
async function renderUnavailable(
  row: UnavailableRow,
  form: ElementForm,
  source: Source,
): Promise<{ element: HTMLElement; action: ReturnType<typeof vi.fn> }> {
  manager = createToastManager();
  const action = vi.fn(() => undefined);
  const args: UnavailableArgs = {
    render: elementFor(form, row.tag ?? "button", source),
    pass: form === "none" ? marked(source) : {},
    disabled: source === "prop",
    owner: source === "owner",
    action,
  };
  render(<>{row.ui(args)}</>);
  await row.setup?.(args);
  await flushTasks(2);
  const element = document.querySelector<HTMLElement>("[data-p]");
  if (element === null) throw new Error(`${row.part}: the marked element is not rendered`);
  return { element, action };
}

describe("an unavailable part runs no click handler (#255, conventions 3.6.2)", () => {
  it.each(unavailableCases)("%s", async (_name, row, form, source) => {
    const { element, action } = await renderUnavailable(row, form, source);
    calls = [];
    let notCancelled = true;
    await act(async () => {
      fireEvent.pointerDown(element);
      fireEvent.keyDown(element, { key: "Enter" });
      notCancelled = fireEvent.click(element);
      await Promise.resolve();
    });
    await flushTasks(2);
    // Rule 1: no `onClick` runs, of the element or of the pass-through props, and nothing is
    // dispatched. Rule 2: the other handlers run.
    expect(calls).not.toContain("click");
    expect(calls).toContain("pointerdown");
    expect(calls).toContain("keydown");
    expect(action).not.toHaveBeenCalled();
    if (element.matches(":disabled")) {
      // The platform's own rule: no click reaches a natively disabled button.
      expect(element).toHaveAttribute("disabled");
    } else {
      expect(element).toHaveAttribute("aria-disabled", "true");
      expect(notCancelled).toBe(false);
      // The click itself still exists: capture handlers see it, already cancelled.
      expect(calls).toContain("clickCapture");
      // Rule 5: no invoker while unavailable and not natively disabled.
      for (const attribute of ["commandfor", "command", "popovertarget"]) {
        expect(element).not.toHaveAttribute(attribute);
      }
    }
    expect(element).toHaveAttribute("data-disabled");
  });

  it("every part with `disabled` has a row or a recorded exemption", () => {
    const rowParts = new Set(UNAVAILABLE_ROWS.map((row) => row.part));
    for (const [part, entry] of Object.entries(UNAVAILABLE_PARTS)) {
      if (!hasTemporal && /^(Calendar|DatePicker)\./.test(part)) continue;
      if (entry === "row") expect.soft(rowParts.has(part as DisabledPart), part).toBe(true);
    }
  });
});

// #329 (button.md 5.3): a part that is disabled while it has focus keeps it. No native `disabled`,
// which would drop focus to the <body>, until focus leaves it.
describe("a part disabled while focused keeps focus (button.md 5.3)", () => {
  const cases = unavailableCases.filter(
    ([, row, form, source]) =>
      (row.tag ?? "button") === "button" && form !== "link" && source !== "element",
  );

  it.each(cases)("%s", async (_name, row, form, source) => {
    // How the part is rendered when it is disabled without focus.
    const fresh = (await renderUnavailable(row, form, source)).element.matches(":disabled");
    cleanup();

    manager = createToastManager();
    const action = vi.fn(() => undefined);
    const args = (disabled: boolean): UnavailableArgs => ({
      render: elementFor(form, "button", "prop"),
      pass: form === "none" ? marked("prop") : {},
      disabled: disabled && source === "prop",
      owner: disabled && source === "owner",
      action,
    });
    const { rerender } = render(<>{row.ui(args(false))}</>);
    await row.setup?.(args(false));
    await flushTasks(2);
    const element = document.querySelector<HTMLElement>("[data-p]")!;
    const disable = (disabled: boolean) => act(async () => rerender(<>{row.ui(args(disabled))}</>));
    // A JS-free overlay is opened by the browser, here by hand (its button is in the popup).
    const popup = element.closest<HTMLElement>("dialog, [popover]");
    if (popup instanceof HTMLDialogElement && !popup.open) popup.showModal();
    else if (popup !== null && !popup.matches(":popover-open, [open]")) popup.showPopover();
    act(() => element.focus());
    expect(element).toHaveFocus();
    action.mockClear(); // a focus may have opened something

    await disable(true);
    expect(document.querySelector("[data-p]")).toBe(element);
    expect(element).toHaveFocus();
    expect(element.matches(":disabled")).toBe(false);
    expect(element).toHaveAttribute("aria-disabled", "true");
    expect(element).toHaveAttribute("data-disabled");
    calls = [];
    let notCancelled = true;
    await act(async () => {
      fireEvent.pointerDown(element);
      fireEvent.keyDown(element, { key: "Enter" });
      notCancelled = fireEvent.click(element);
      await Promise.resolve();
    });
    expect(notCancelled).toBe(false);
    expect(calls).not.toContain("click");
    expect(action).not.toHaveBeenCalled();

    // Enabled again before focus left: as if nothing had happened.
    await disable(false);
    expect(element).toHaveFocus();
    expect(element.matches(":disabled")).toBe(false);
    expect(element).not.toHaveAttribute("aria-disabled");
    expect(element).not.toHaveAttribute("data-disabled");

    // Focus leaves it: as every disabled part of its kind.
    await disable(true);
    expect(element).toHaveFocus();
    await act(async () => element.blur());
    expect(element.matches(":disabled")).toBe(fresh);
    if (fresh) expect(element).not.toHaveAttribute("aria-disabled");
    else expect(element).toHaveAttribute("aria-disabled", "true");
  });
});

/** A pure trigger with an action that settles when the test ends; ignore or run. */
interface PendingRow {
  readonly name: string;
  readonly mode: "ignore" | "run";
  readonly ui: (args: UnavailableArgs) => ReactNode;
  readonly setup?: (args: UnavailableArgs) => Promise<void>;
}

/** Actions in flight until `settleAll`: a never-settling one would hold every later file's
 * transitions in this worker (React entangles async actions per React instance). */
const inFlight: (() => void)[] = [];
const never = () =>
  new Promise<undefined>((resolve) => {
    inFlight.push(() => resolve(undefined));
  });
async function settleAll(): Promise<void> {
  await act(async () => {
    for (const resolve of inFlight.splice(0)) resolve();
    await Promise.resolve();
  });
}
// A failed row still settles its actions; the rows themselves settle them inside `act`.
afterEach(settleAll);

const PENDING_ROWS: readonly PendingRow[] = [
  {
    name: 'Button whilePending="ignore"',
    mode: "ignore",
    ui: (a) => (
      <Button action={a.action} render={a.render} {...a.pass}>
        Pay
      </Button>
    ),
  },
  {
    name: "Button (run)",
    mode: "run",
    ui: (a) => (
      <Button whilePending="run" action={a.action} render={a.render} {...a.pass}>
        Pay
      </Button>
    ),
  },
  {
    name: "Menu.Item (closing: ignore)",
    mode: "ignore",
    ui: (a) =>
      inMenu(
        <Menu.Item action={a.action} render={a.render} {...a.pass}>
          Archive
        </Menu.Item>,
      ),
  },
  {
    name: "Dialog.Close with action (ignore)",
    mode: "ignore",
    ui: (a) => (
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="Edit">
          <Dialog.Close action={a.action} render={a.render} {...a.pass}>
            Save
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "Popover.Close with action (ignore)",
    mode: "ignore",
    ui: (a) => (
      <Popover.Root defaultOpen>
        <Popover.Trigger>Share</Popover.Trigger>
        <Popover.Popup aria-label="Share">
          <Popover.Close action={a.action} render={a.render} {...a.pass}>
            Copy
          </Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    ),
  },
  {
    name: "AlertDialog.Action (ignore)",
    mode: "ignore",
    ui: (a) => (
      <AlertDialog.Root defaultOpen>
        <AlertDialog.Popup>
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
          <AlertDialog.Action action={a.action} render={a.render} {...a.pass}>
            Delete
          </AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    name: "Toast.Action (closing: ignore)",
    mode: "ignore",
    ui: (a) => toastUi(() => <Toast.Action action={a.action} render={a.render} {...a.pass} />),
    setup: addToast,
  },
];

const pendingCases = PENDING_ROWS.flatMap((row) =>
  formsFor("button").map((form) => [`${row.name}, ${form}`, row, form] as const),
);

describe("a pure trigger ignoring a pending action runs no click handler (#255)", () => {
  it.each(pendingCases)("%s", async (_name, row, form) => {
    manager = createToastManager();
    const action = vi.fn(never);
    const args: UnavailableArgs = {
      render: elementFor(form, "button", "prop"),
      pass: form === "none" ? marked("prop") : {},
      disabled: false,
      owner: false,
      action: action as unknown as () => undefined,
    };
    render(<>{row.ui(args)}</>);
    await row.setup?.(args);
    await flushTasks(2);
    const element = document.querySelector<HTMLElement>("[data-p]")!;
    await act(async () => {
      fireEvent.click(element);
      await Promise.resolve();
    });
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    calls = [];
    let notCancelled = true;
    await act(async () => {
      fireEvent.pointerDown(element);
      fireEvent.keyDown(element, { key: "Shift" });
      notCancelled = fireEvent.click(element);
      await Promise.resolve();
    });
    await flushTasks(2);
    expect(calls).toContain("pointerdown");
    expect(calls).toContain("keydown");
    expect(calls).toContain("clickCapture");
    if (row.mode === "ignore") {
      expect(element).toHaveAttribute("aria-disabled", "true");
      expect(calls).not.toContain("click");
      expect(notCancelled).toBe(false);
      expect(action).toHaveBeenCalledTimes(1);
    } else {
      // `"run"`: the part is never unavailable because of pending.
      expect(element).not.toHaveAttribute("aria-disabled");
      expect(calls).toContain("click");
      expect(action).toHaveBeenCalledTimes(2);
    }
  });
});

describe("compositions are unavailable when either part is (#255, conventions 3.6.2 rule 4)", () => {
  /** Asserts the element is unavailable, carries both marks and is no invoker. */
  function expectUnavailable(element: HTMLElement) {
    if (!element.matches(":disabled")) {
      expect(element).toHaveAttribute("aria-disabled", "true");
    }
    expect(element).toHaveAttribute("data-disabled");
    for (const attribute of ["commandfor", "command", "popovertarget"]) {
      expect(element).not.toHaveAttribute(attribute);
    }
  }

  async function click(element: HTMLElement): Promise<boolean> {
    let notCancelled = true;
    await act(async () => {
      notCancelled = fireEvent.click(element);
      await Promise.resolve();
    });
    await flushTasks(2);
    return notCancelled;
  }

  const dialog = (open: () => undefined, trigger: ReactNode) => (
    <Dialog.Root openChangeAction={open}>
      {trigger}
      <Dialog.Popup aria-label="Edit">Form</Dialog.Popup>
    </Dialog.Root>
  );

  const rows: readonly (readonly [
    string,
    (open: () => undefined, inner: () => undefined) => ReactNode,
  ])[] = [
    [
      "Dialog.Trigger > Menu.Item disabled (inner)",
      (open) =>
        inMenu(
          dialog(
            open,
            <Dialog.Trigger render={<Menu.Item disabled data-p="" />}>Export</Dialog.Trigger>,
          ),
        ),
    ],
    [
      "Menu.Item disabled > Dialog.Trigger (outer)",
      (open) =>
        inMenu(
          dialog(
            open,
            <Menu.Item disabled data-p="" render={<Dialog.Trigger />}>
              Export
            </Menu.Item>,
          ),
        ),
    ],
    [
      "Dialog.Trigger > Button disabled",
      (open) =>
        dialog(open, <Dialog.Trigger render={<Button disabled data-p="" />}>Edit</Dialog.Trigger>),
    ],
    [
      "Dialog.Trigger > Button disabled focusableWhenDisabled",
      (open) =>
        dialog(
          open,
          <Dialog.Trigger render={<Button disabled focusableWhenDisabled data-p="" />}>
            Edit
          </Dialog.Trigger>,
        ),
    ],
    [
      "Dialog.Trigger disabled > Button action",
      (open, inner) =>
        dialog(
          open,
          <Dialog.Trigger disabled render={<Button action={inner} data-p="" />}>
            Edit
          </Dialog.Trigger>,
        ),
    ],
    [
      "Dialog.Trigger disabled > Button focusableWhenDisabled action",
      (open, inner) =>
        dialog(
          open,
          <Dialog.Trigger
            disabled
            render={<Button focusableWhenDisabled action={inner} data-p="" />}
          >
            Edit
          </Dialog.Trigger>,
        ),
    ],
    [
      "Dialog.Trigger > Tabs.Tab disabled",
      (open, inner) => (
        <Tabs.Root defaultValue="b" valueChangeAction={inner}>
          <Tabs.List aria-label="Sections">
            {dialog(
              open,
              <Dialog.Trigger render={<Tabs.Tab value="a" disabled data-p="" />}>A</Dialog.Trigger>,
            )}
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>
      ),
    ],
    [
      "Dialog.Trigger > Tabs.Tab under a disabled Tabs.Root (the inner part's context)",
      (open, inner) => (
        <Tabs.Root defaultValue="b" disabled valueChangeAction={inner}>
          <Tabs.List aria-label="Sections">
            {dialog(
              open,
              <Dialog.Trigger render={<Tabs.Tab value="a" data-p="" />}>A</Dialog.Trigger>,
            )}
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>
      ),
    ],
    [
      "Dialog.Trigger disabled > Tabs.Tab",
      (open, inner) => (
        <Tabs.Root defaultValue="b" valueChangeAction={inner}>
          <Tabs.List aria-label="Sections">
            {dialog(
              open,
              <Dialog.Trigger disabled render={<Tabs.Tab value="a" data-p="" />}>
                A
              </Dialog.Trigger>,
            )}
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>
      ),
    ],
    [
      "in a Toolbar: Popover.Trigger > Toggle disabled",
      (open, inner) =>
        inToolbar(
          <Popover.Root openChangeAction={open}>
            <Popover.Trigger render={<Toggle disabled pressedChangeAction={inner} data-p="" />}>
              Color
            </Popover.Trigger>
            <Popover.Popup aria-label="Color">Swatches</Popover.Popup>
          </Popover.Root>,
        ),
    ],
    [
      "in a Toolbar: Popover.Trigger disabled > Toggle",
      (open, inner) =>
        inToolbar(
          <Popover.Root openChangeAction={open}>
            <Popover.Trigger disabled render={<Toggle pressedChangeAction={inner} data-p="" />}>
              Color
            </Popover.Trigger>
            <Popover.Popup aria-label="Color">Swatches</Popover.Popup>
          </Popover.Root>,
        ),
    ],
    [
      "Dialog.Close > Button disabled",
      (open) => (
        <Dialog.Root defaultOpen openChangeAction={open}>
          <Dialog.Popup aria-label="Edit">
            <Dialog.Close render={<Button disabled data-p="" />}>Close</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      ),
    ],
    [
      "Dialog.Close disabled > Button action",
      (open, inner) => (
        <Dialog.Root defaultOpen openChangeAction={open}>
          <Dialog.Popup aria-label="Edit">
            <Dialog.Close disabled render={<Button action={inner} data-p="" />}>
              Close
            </Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      ),
    ],
  ];

  it.each(rows)(
    "%s: no open or close, no inner action, both marks, no invoker",
    async (_name, ui) => {
      const open = vi.fn(() => undefined);
      const inner = vi.fn(() => undefined);
      render(<>{ui(open, inner)}</>);
      await flushTasks(2);
      const element = document.querySelector<HTMLElement>("[data-p]")!;
      expectUnavailable(element);
      const notCancelled = await click(element);
      if (!element.matches(":disabled")) expect(notCancelled).toBe(false);
      expect(open).not.toHaveBeenCalled();
      expect(inner).not.toHaveBeenCalled();
      expectUnavailable(element);
    },
  );

  it("the outer part reads the inner part's disabled: Dialog.Trigger's state.disabled", () => {
    const state = vi.fn();
    render(
      inMenu(
        dialog(
          () => undefined,
          <Dialog.Trigger
            className={(s) => {
              state(s.disabled);
              return undefined;
            }}
            render={<Menu.Item disabled data-p="" />}
          >
            Export
          </Dialog.Trigger>,
        ),
      ),
    );
    expect(state).toHaveBeenLastCalledWith(true);
  });

  it("a Popover.Trigger rendering an ignoring Button does not toggle while the action runs", async () => {
    const open = vi.fn(() => undefined);
    const action = vi.fn(never);
    render(
      <Popover.Root openChangeAction={open}>
        <Popover.Trigger render={<Button whilePending="ignore" action={action} data-p="" />}>
          Sync
        </Popover.Trigger>
        <Popover.Popup aria-label="Sync">Status</Popover.Popup>
      </Popover.Root>,
    );
    const element = document.querySelector<HTMLElement>("[data-p]")!;
    await click(element);
    expect(open).toHaveBeenCalledTimes(1);
    expect(action).toHaveBeenCalledTimes(1);
    expect(element).toHaveAttribute("aria-disabled", "true");
    expect(await click(element)).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("server HTML: a disabled Menu.Item composed with a Dialog.Trigger is no invoker (rule 5)", () => {
    for (const ui of [
      <Dialog.Trigger key="inner" render={<Menu.Item disabled />}>
        Export
      </Dialog.Trigger>,
      <Menu.Item key="outer" disabled render={<Dialog.Trigger />}>
        Export
      </Menu.Item>,
    ]) {
      const html = renderToString(
        <Menu.Root defaultOpen>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Popup aria-label="Actions">
            <Dialog.Root>
              {ui}
              <Dialog.Popup aria-label="Export">Form</Dialog.Popup>
            </Dialog.Root>
          </Menu.Popup>
        </Menu.Root>,
      );
      const item = /<button[^>]*role="menuitem"[^>]*>/.exec(html)?.[0] ?? "";
      expect(item).toContain('aria-disabled="true"');
      expect(item).not.toContain("commandfor");
      expect(item).not.toContain("command=");
    }
  });
});

describe("not parts of the rule (#255, asserted rather than skipped)", () => {
  it("a click on a control nested in a disabled <summary> Trigger is not cancelled", async () => {
    render(
      <Accordion.Root>
        <Accordion.Item value="a" disabled>
          <Accordion.Trigger>
            Shipping <a href="#terms">terms</a>
          </Accordion.Trigger>
          <Accordion.Panel>Panel</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>,
    );
    const link = document.querySelector<HTMLElement>('a[href="#terms"]')!;
    let notCancelled = false;
    act(() => {
      notCancelled = fireEvent.click(link);
    });
    expect(notCancelled).toBe(true);
    // The summary itself is cancelled.
    let summaryNotCancelled = true;
    act(() => {
      summaryNotCancelled = fireEvent.click(link.closest("summary")!);
    });
    expect(summaryNotCancelled).toBe(false);
  });

  it.each([
    [
      "Tooltip.Trigger of a disabled Tooltip.Root",
      (onClick: () => void) => (
        <Tooltip.Root disabled>
          <Tooltip.Trigger render={<button data-p="" onClick={onClick} />}>Bold</Tooltip.Trigger>
          <Tooltip.Popup>Bold text</Tooltip.Popup>
        </Tooltip.Root>
      ),
    ],
    [
      "HoverCard.Trigger of a disabled HoverCard.Root",
      (onClick: () => void) => (
        <HoverCard.Root disabled>
          <HoverCard.Trigger href="#p" render={<a data-p="" onClick={onClick} />}>
            Profile
          </HoverCard.Trigger>
          <HoverCard.Popup>Card</HoverCard.Popup>
        </HoverCard.Root>
      ),
    ],
    [
      "a disabled Menu.ContextTrigger",
      (onClick: () => void) => (
        <Menu.Root>
          <Menu.ContextTrigger disabled render={<div data-p="" onClick={onClick} />}>
            Canvas
          </Menu.ContextTrigger>
          <Menu.Popup aria-label="Canvas">
            <Menu.Item>Paste</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      ),
    ],
  ])("%s runs the element's onClick", async (_name, ui) => {
    const onClick = vi.fn();
    render(ui(onClick));
    await flushTasks(2);
    act(() => {
      fireEvent.click(document.querySelector<HTMLElement>("[data-p]")!);
    });
    expect(onClick).toHaveBeenCalledOnce();
  });
});
describe("a disabled Tooltip or HoverCard Root does not mark the part it renders (#255 review S1)", () => {
  it("a Button under a disabled Tooltip.Root has no data-disabled and runs its action", async () => {
    const action = vi.fn();
    render(
      <Tooltip.Root disabled>
        <Tooltip.Trigger render={<Button action={action} data-p="" />}>Save</Tooltip.Trigger>
        <Tooltip.Popup>Saves the draft</Tooltip.Popup>
      </Tooltip.Root>,
    );
    await flushTasks(2);
    const element = document.querySelector<HTMLElement>("[data-p]")!;
    expect(element).not.toHaveAttribute("data-disabled");
    expect(element).not.toHaveAttribute("aria-disabled");
    expect(element).toBeEnabled();
    await act(async () => {
      fireEvent.click(element);
      await Promise.resolve();
    });
    expect(action).toHaveBeenCalledOnce();
  });

  it("a Menu.Item under a disabled Tooltip.Root is not skipped when the menu opens", async () => {
    const action = vi.fn();
    const { calls } = watchShow();
    render(
      <Menu.Root>
        <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
        <Menu.Popup aria-label="Actions">
          <Tooltip.Root disabled>
            <Tooltip.Trigger render={<Menu.Item action={action} data-p="" />}>New</Tooltip.Trigger>
            <Tooltip.Popup>Creates a file</Tooltip.Popup>
          </Tooltip.Root>
          <Menu.Item>Open</Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );
    const trigger = document.querySelector<HTMLElement>('[data-testid="trigger"]')!;
    trigger.focus();
    await setupUser().keyboard("{ArrowDown}");
    await flushTasks(2);
    const item = document.querySelector<HTMLElement>("[data-p]")!;
    expect(item).not.toHaveAttribute("data-disabled");
    expect(item).not.toHaveAttribute("aria-disabled");
    // `edgeItem` (open focus) picks the first item, not the one after it.
    expect(calls[0]?.autofocus).toBe(item);
  });
});

describe("an unavailable part's own key and pointer handlers refuse too (#255 review S2)", () => {
  /** An outer part's mark (conventions 3.6.2 rule 4), written as a consumer would. */
  const outer = { "aria-disabled": "true" } as const;

  it("Menu.Trigger: ArrowDown does not open", async () => {
    const open = vi.fn(() => undefined);
    render(
      <Menu.Root openChangeAction={open}>
        <Menu.Trigger data-p="" {...outer}>
          File
        </Menu.Trigger>
        <Menu.Popup aria-label="File">
          <Menu.Item>New</Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );
    const trigger = document.querySelector<HTMLElement>("[data-p]")!;
    await act(async () => {
      fireEvent.keyDown(trigger, { key: "ArrowDown" });
      fireEvent.keyDown(trigger, { key: "ArrowUp" });
      await Promise.resolve();
    });
    await flushTasks(2);
    expect(open).not.toHaveBeenCalled();
  });

  it("Menu.SubmenuTrigger: ArrowRight and hover do not open", async () => {
    const open = vi.fn(() => undefined);
    render(
      inMenu(
        <Menu.Root openChangeAction={open} delay={0}>
          <Menu.SubmenuTrigger data-p="" {...outer}>
            More
          </Menu.SubmenuTrigger>
          <Menu.Popup aria-label="More">
            <Menu.Item>Inner</Menu.Item>
          </Menu.Popup>
        </Menu.Root>,
      ),
    );
    await flushTasks(2);
    const trigger = document.querySelector<HTMLElement>("[data-p]")!;
    await act(async () => {
      fireEvent.keyDown(trigger, { key: "ArrowRight" });
      fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
      await Promise.resolve();
    });
    await flushTasks(3);
    expect(open).not.toHaveBeenCalled();
  });

  it("NumberField.Increment: a press does not step", async () => {
    const change = vi.fn(() => undefined);
    render(
      <NumberField.Root defaultValue={5} valueChangeAction={change}>
        <NumberField.Label>Count</NumberField.Label>
        <NumberField.Input />
        <NumberField.Increment data-p="" {...outer} />
      </NumberField.Root>,
    );
    const button = document.querySelector<HTMLElement>("[data-p]")!;
    let notCancelled = true;
    await act(async () => {
      notCancelled = fireEvent.pointerDown(button, { button: 0, isPrimary: true, pointerId: 1 });
      fireEvent.pointerUp(button, { button: 0, isPrimary: true, pointerId: 1 });
      await Promise.resolve();
    });
    await flushTasks(2);
    expect(notCancelled).toBe(false);
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toHaveValue("5");
  });
});
