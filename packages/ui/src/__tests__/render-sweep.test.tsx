// #243 (conventions 1.4 "Merged refs"): every public part that accepts `render`, rendered with a
// `render` element whose component merges refs React-18-style (`OldStyleRef`: a new function per
// render, no cleanup, like react-router's `Link`), then re-rendered several times. React calls
// the part's merged ref with `null` and the element again on each re-render; no part may throw,
// warn, or leave a listener behind. `RENDER_PARTS` is typed from the package's exports
// (render-parts.ts), so a new part with `render` fails the type check until it is swept here.
import { act, render } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { Accordion } from "../accordion/index.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Avatar } from "../avatar/index.js";
import { Button } from "../button/index.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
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
import { flushTasks } from "./helpers.js";
import { OldStyleRef, oldStyleNodes, sawNull, trackListeners } from "./old-style-ref.js";
import type { RenderPart } from "./render-parts.js";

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
      <Combobox.Root multiple defaultValue={["jp"]} defaultOpen>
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
    expect([...swept].sort()).toEqual(Object.keys(RENDER_PARTS).sort());
  });
});
