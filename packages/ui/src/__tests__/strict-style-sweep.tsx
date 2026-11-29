// The SSR sweep of design/testing.md 10.1 "Strict style attributes": one tree with every part that
// renders a library `style`, with every prop that adds one. Each such element carries
// `data-sweep="<name>"` (on the part, or on a wrapper for an element the part renders itself), so
// a row can find it. Used by csp.test.tsx (server HTML) and csp-strict.browser.test.tsx.
import type { ReactNode } from "react";
import { Accordion } from "../accordion/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Combobox } from "../combobox/index.js";
import { Drawer } from "../drawer/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { Meter } from "../meter/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { Popover } from "../popover/index.js";
import { Progress } from "../progress/index.js";
import { Slider } from "../slider/index.js";
import { Tabs } from "../tabs/index.js";
import { Tooltip } from "../tooltip/index.js";

/** The sweep's parts, by `data-sweep` name. */
export function StrictStyleSweep({ children }: { children?: ReactNode }): ReactNode {
  return (
    <>
      <Popover.Root>
        <Popover.Trigger>Open popover</Popover.Trigger>
        <Popover.Popup data-sweep="popover-popup" side="top" align="start" aria-label="Popover">
          Popover body
        </Popover.Popup>
      </Popover.Root>
      <Tooltip.Root>
        <Tooltip.Trigger data-sweep="tooltip-trigger" experimental_interestFor>
          Bold
        </Tooltip.Trigger>
        <Tooltip.Popup data-sweep="tooltip-popup">Bold text</Tooltip.Popup>
      </Tooltip.Root>
      <HoverCard.Root>
        <HoverCard.Trigger data-sweep="hover-card-trigger" href="#profile" experimental_interestFor>
          Profile
        </HoverCard.Trigger>
        <HoverCard.Popup data-sweep="hover-card-popup" side="right">
          Card
        </HoverCard.Popup>
      </HoverCard.Root>
      {/* Open, so that its content (the submenu's Popup) is in the server HTML. */}
      <Menu.Root defaultOpen>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Popup data-sweep="menu-popup" keepMounted aria-label="Actions">
          <Menu.Item>Open</Menu.Item>
          <Menu.Root>
            <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
            <Menu.Popup data-sweep="submenu-popup" keepMounted aria-label="More">
              <Menu.Item>Archive</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Menu.Root>
      <Menu.Root>
        <Menu.ContextTrigger data-sweep="context-trigger">Row</Menu.ContextTrigger>
        <Menu.Popup keepMounted aria-label="Row">
          <Menu.Item>Rename</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
      <NavigationMenu.Root aria-label="Site">
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>Docs</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-sweep="navigation-menu-popup">
              <NavigationMenu.Link href="#guide">Guide</NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
      <Combobox.Root>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input />
        <Combobox.Popup data-sweep="combobox-popup">
          <Combobox.List>
            <Combobox.Option value="jp">Japan</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
      <MultiSelect.Root required name="tags">
        <MultiSelect.Label>Tags</MultiSelect.Label>
        <span data-sweep="multi-select-validity">
          <MultiSelect.Trigger>
            <MultiSelect.Value placeholder="None" />
          </MultiSelect.Trigger>
        </span>
        <MultiSelect.Popup data-sweep="multi-select-popup">
          <MultiSelect.List>
            <MultiSelect.Option value="a">A</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
      <Drawer.Root>
        <Drawer.Trigger>Open drawer</Drawer.Trigger>
        <Drawer.Popup data-sweep="drawer-popup" side="bottom" swipeDismiss keepMounted>
          <Drawer.Title>Drawer</Drawer.Title>
        </Drawer.Popup>
      </Drawer.Root>
      <Slider.Root data-sweep="slider-root" defaultValue={30} aria-label="Volume">
        <Slider.Track data-sweep="slider-track">
          <Slider.Thumb data-sweep="slider-thumb" aria-label="Volume" />
        </Slider.Track>
      </Slider.Root>
      <Slider.Root
        data-sweep="slider-vertical"
        defaultValue={[20, 70]}
        orientation="vertical"
        aria-label="Range"
      >
        <Slider.Track>
          <Slider.Thumb index={0} aria-label="From" />
          <Slider.Thumb index={1} aria-label="To" />
        </Slider.Track>
      </Slider.Root>
      <NumberField.Root defaultValue={3} name="count">
        <NumberField.Label>Count</NumberField.Label>
        <span data-sweep="number-field">
          <NumberField.Input />
        </span>
      </NumberField.Root>
      <OTPField.Root data-sweep="otp-root" length={4}>
        <OTPField.Input aria-label="Code" />
        <OTPField.Slot index={0} />
        <OTPField.Slot index={1} />
        <OTPField.Slot index={2} />
        <OTPField.Slot index={3} />
      </OTPField.Root>
      <Accordion.Root data-sweep="accordion-root" experimental_interpolateSize>
        <Accordion.Item value="a">
          <Accordion.Trigger>A</Accordion.Trigger>
          <Accordion.Panel>Panel</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
      <Collapsible.Root data-sweep="collapsible-root" experimental_interpolateSize>
        <Collapsible.Trigger>More</Collapsible.Trigger>
        <Collapsible.Panel>Panel</Collapsible.Panel>
      </Collapsible.Root>
      <Progress.Root data-sweep="progress-root" value={60} aria-label="Upload">
        <Progress.Track>
          <Progress.Indicator />
        </Progress.Track>
      </Progress.Root>
      <Meter.Root
        data-sweep="meter-root"
        value={40}
        low={30}
        high={80}
        optimum={90}
        aria-label="Battery"
      >
        <Meter.Track>
          <Meter.Indicator />
        </Meter.Track>
      </Meter.Root>
      <Tabs.Root defaultValue="one">
        <Tabs.List aria-label="Sections">
          <Tabs.Tab data-sweep="tabs-tab" value="one">
            One
          </Tabs.Tab>
          <Tabs.Tab value="two">Two</Tabs.Tab>
          <Tabs.Indicator data-sweep="tabs-indicator" />
        </Tabs.List>
        <Tabs.Panel value="one">One panel</Tabs.Panel>
        <Tabs.Panel value="two">Two panel</Tabs.Panel>
      </Tabs.Root>
      {children}
    </>
  );
}

/** Every `data-sweep` name the tree renders. */
export const SWEEP_NAMES = [
  "popover-popup",
  "tooltip-trigger",
  "tooltip-popup",
  "hover-card-trigger",
  "hover-card-popup",
  "menu-popup",
  "submenu-popup",
  "context-trigger",
  "navigation-menu-popup",
  "combobox-popup",
  "multi-select-validity",
  "multi-select-popup",
  "drawer-popup",
  "slider-root",
  "slider-track",
  "slider-thumb",
  "slider-vertical",
  "number-field",
  "otp-root",
  "accordion-root",
  "collapsible-root",
  "progress-root",
  "meter-root",
  "tabs-tab",
  "tabs-indicator",
] as const;
