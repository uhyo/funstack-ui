// #255 audit probe. Copy into `packages/ui/src/probe254/` and run
// `pnpm exec vitest run --project jsdom src/probe254/` from `packages/ui`. It reports through a
// failing `report` test on purpose. Rows: each part disabled, in four element forms
// (`default`: handlers as pass-through props; a host element; a host link; a component).
import { act, fireEvent, render } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { expect, it } from "vitest";
import { Accordion } from "../accordion/index.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Form } from "../form/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { Menubar } from "../menubar/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { NumberField } from "../number-field/index.js";
import { Popover } from "../popover/index.js";
import { Slider } from "../slider/index.js";
import { Tabs } from "../tabs/index.js";
import { createToastManager, Toast } from "../toast/index.js";
import { Toggle } from "../toggle/index.js";
import { ToggleGroup } from "../toggle-group/index.js";
import { Toolbar } from "../toolbar/index.js";
import { Tooltip } from "../tooltip/index.js";
import { flushTasks } from "../__tests__/helpers.js";

let calls: string[] = [];
const h = () => ({
  onClick: () => calls.push("click"),
  onKeyDown: () => calls.push("keydown"),
  onPointerDown: () => calls.push("pointerdown"),
  onMouseDown: () => calls.push("mousedown"),
  onContextMenu: () => calls.push("contextmenu"),
});
function Comp({ tag = "button", ...props }: Record<string, unknown> & { tag?: string }) {
  const Tag = tag as "button";
  return <Tag {...props} />;
}
type R = (tag?: string) => ReactElement<Record<never, never>> | undefined;
const forms: Record<string, R> = {
  default: () => undefined,
  host: (tag = "button") => {
    const T = tag as "button";
    return <T data-p="" {...h()} />;
  },
  hostLink: (tag) => (tag && tag !== "button" ? undefined : <a href="#x" data-p="" {...h()} />),
  component: (tag = "button") => <Comp tag={tag} data-p="" {...h()} />,
};
interface Row {
  name: string;
  tag?: string;
  ui: (r: R, pass: Record<string, unknown>) => ReactNode;
  setup?: () => Promise<void>;
}
let manager = createToastManager();
const menu = (item: ReactNode) => (
  <Menu.Root defaultOpen>
    <Menu.Trigger>t</Menu.Trigger>
    <Menu.Popup aria-label="m">{item}</Menu.Popup>
  </Menu.Root>
);
const toast = (part: (t: never) => ReactNode) => (
  <Toast.Viewport manager={manager}>
    {({ toasts }) => toasts.map((t) => <Toast.Root key={t.id} toast={t}>{part(t as never)}</Toast.Root>)}
  </Toast.Viewport>
);
const addToast = async () => {
  await act(async () => {
    manager({ title: "x", duration: null, action: { label: "Undo", action: () => {} } });
    await Promise.resolve();
  });
};
const rows: Row[] = [
  { name: "Button action", ui: (r, p) => <Button disabled action={() => {}} render={r()} {...p}>x</Button> },
  { name: "Button focusableWhenDisabled", ui: (r, p) => <Button disabled focusableWhenDisabled action={() => {}} render={r()} {...p}>x</Button> },
  { name: "Button submit", ui: (r, p) => <form><Button disabled type="submit" render={r()} {...p}>x</Button></form> },
  { name: "Button in Toolbar", ui: (r, p) => <Toolbar.Root aria-label="t"><Button disabled action={() => {}} render={r()} {...p}>x</Button></Toolbar.Root> },
  {
    name: "Button pending ignore",
    ui: (r, p) => <Button whilePending="ignore" action={() => new Promise(() => {})} render={r()} {...p}>x</Button>,
    setup: async () => {
      await act(async () => {
        fireEvent.click(document.querySelector("[data-q]")!);
      });
    },
  },
  { name: "Toggle", ui: (r, p) => <Toggle disabled render={r()} {...p}>x</Toggle> },
  { name: "Toggle in Toolbar", ui: (r, p) => <Toolbar.Root aria-label="t"><Toggle disabled render={r()} {...p}>x</Toggle></Toolbar.Root> },
  { name: "ToggleGroup.Item", ui: (r, p) => <ToggleGroup.Root aria-label="a"><ToggleGroup.Item disabled value="a" render={r()} {...p}>x</ToggleGroup.Item><ToggleGroup.Item value="b">y</ToggleGroup.Item></ToggleGroup.Root> },
  { name: "ToggleGroup.Root disabled", ui: (r, p) => <ToggleGroup.Root disabled aria-label="a"><ToggleGroup.Item value="a" render={r()} {...p}>x</ToggleGroup.Item></ToggleGroup.Root> },
  { name: "Tabs.Tab", ui: (r, p) => <Tabs.Root defaultValue="b"><Tabs.List aria-label="a"><Tabs.Tab disabled value="a" render={r()} {...p}>x</Tabs.Tab><Tabs.Tab value="b">y</Tabs.Tab></Tabs.List></Tabs.Root> },
  { name: "Accordion.Trigger (library)", tag: "summary", ui: (r, p) => <Accordion.Root valueChangeAction={() => {}}><Accordion.Item value="a" disabled><Accordion.Trigger render={r("summary")} {...p}>x</Accordion.Trigger><Accordion.Panel>p</Accordion.Panel></Accordion.Item></Accordion.Root> },
  { name: "Accordion.Trigger (JS-free)", tag: "summary", ui: (r, p) => <Accordion.Root><Accordion.Item value="a" disabled><Accordion.Trigger render={r("summary")} {...p}>x</Accordion.Trigger><Accordion.Panel>p</Accordion.Panel></Accordion.Item></Accordion.Root> },
  { name: "Collapsible.Trigger", tag: "summary", ui: (r, p) => <Collapsible.Root disabled openChangeAction={() => {}}><Collapsible.Trigger render={r("summary")} {...p}>x</Collapsible.Trigger><Collapsible.Panel>p</Collapsible.Panel></Collapsible.Root> },
  { name: "Menu.Trigger", ui: (r, p) => <Menu.Root><Menu.Trigger disabled render={r()} {...p}>x</Menu.Trigger><Menu.Popup aria-label="m"><Menu.Item>i</Menu.Item></Menu.Popup></Menu.Root> },
  { name: "Menu.Trigger in Menubar", ui: (r, p) => <Menubar aria-label="b"><Menu.Root><Menu.Trigger disabled render={r()} {...p}>x</Menu.Trigger><Menu.Popup aria-label="m"><Menu.Item>i</Menu.Item></Menu.Popup></Menu.Root></Menubar> },
  { name: "Menu.Item", ui: (r, p) => menu(<Menu.Item disabled action={() => {}} render={r()} {...p}>i</Menu.Item>) },
  { name: "Menu.CheckboxItem", ui: (r, p) => menu(<Menu.CheckboxItem disabled render={r()} {...p}>i</Menu.CheckboxItem>) },
  { name: "Menu.RadioItem", ui: (r, p) => menu(<Menu.RadioGroup><Menu.RadioItem value="a" disabled render={r()} {...p}>i</Menu.RadioItem></Menu.RadioGroup>) },
  { name: "Menu.SubmenuTrigger", ui: (r, p) => menu(<Menu.Root><Menu.SubmenuTrigger disabled render={r()} {...p}>s</Menu.SubmenuTrigger><Menu.Popup aria-label="s"><Menu.Item>i</Menu.Item></Menu.Popup></Menu.Root>) },
  { name: "Menu.ContextTrigger", tag: "div", ui: (r, p) => <Menu.Root><Menu.ContextTrigger disabled render={r("div")} {...p}>s</Menu.ContextTrigger><Menu.Popup aria-label="s"><Menu.Item>i</Menu.Item></Menu.Popup></Menu.Root> },
  { name: "Dialog.Trigger (library)", ui: (r, p) => <Dialog.Root openChangeAction={() => {}}><Dialog.Trigger disabled render={r()} {...p}>x</Dialog.Trigger><Dialog.Popup>p</Dialog.Popup></Dialog.Root> },
  { name: "Dialog.Trigger (JS-free)", ui: (r, p) => <Dialog.Root><Dialog.Trigger disabled render={r()} {...p}>x</Dialog.Trigger><Dialog.Popup>p</Dialog.Popup></Dialog.Root> },
  { name: "Dialog.Close (library)", ui: (r, p) => <Dialog.Root defaultOpen openChangeAction={() => {}}><Dialog.Popup><Dialog.Close disabled render={r()} {...p}>x</Dialog.Close></Dialog.Popup></Dialog.Root> },
  { name: "Dialog.Close (JS-free)", ui: (r, p) => <Dialog.Root defaultOpen><Dialog.Popup><Dialog.Close disabled render={r()} {...p}>x</Dialog.Close></Dialog.Popup></Dialog.Root> },
  { name: "AlertDialog.Action", ui: (r, p) => <AlertDialog.Root defaultOpen><AlertDialog.Popup><AlertDialog.Title>t</AlertDialog.Title><AlertDialog.Cancel>c</AlertDialog.Cancel><AlertDialog.Action disabled action={() => {}} render={r()} {...p}>x</AlertDialog.Action></AlertDialog.Popup></AlertDialog.Root> },
  { name: "AlertDialog.Cancel", ui: (r, p) => <AlertDialog.Root defaultOpen><AlertDialog.Popup><AlertDialog.Title>t</AlertDialog.Title><AlertDialog.Cancel disabled render={r()} {...p}>c</AlertDialog.Cancel></AlertDialog.Popup></AlertDialog.Root> },
  { name: "Drawer.Trigger", ui: (r, p) => <Drawer.Root><Drawer.Trigger disabled render={r()} {...p}>x</Drawer.Trigger><Drawer.Popup>p</Drawer.Popup></Drawer.Root> },
  { name: "Popover.Trigger (library)", ui: (r, p) => <Popover.Root openChangeAction={() => {}}><Popover.Trigger disabled render={r()} {...p}>x</Popover.Trigger><Popover.Popup>p</Popover.Popup></Popover.Root> },
  { name: "Popover.Trigger (JS-free)", ui: (r, p) => <Popover.Root><Popover.Trigger disabled render={r()} {...p}>x</Popover.Trigger><Popover.Popup>p</Popover.Popup></Popover.Root> },
  { name: "Popover.Close (library)", ui: (r, p) => <Popover.Root defaultOpen openChangeAction={() => {}}><Popover.Trigger>t</Popover.Trigger><Popover.Popup><Popover.Close disabled render={r()} {...p}>x</Popover.Close></Popover.Popup></Popover.Root> },
  { name: "NavigationMenu.Trigger (JS-free)", ui: (r, p) => <NavigationMenu.Root aria-label="n"><NavigationMenu.List><NavigationMenu.Item><NavigationMenu.Trigger disabled render={r()} {...p}>x</NavigationMenu.Trigger><NavigationMenu.Popup>p</NavigationMenu.Popup></NavigationMenu.Item></NavigationMenu.List></NavigationMenu.Root> },
  { name: "NavigationMenu.Trigger (library)", ui: (r, p) => <NavigationMenu.Root aria-label="n"><NavigationMenu.List><NavigationMenu.Item openChangeAction={() => {}}><NavigationMenu.Trigger disabled render={r()} {...p}>x</NavigationMenu.Trigger><NavigationMenu.Popup>p</NavigationMenu.Popup></NavigationMenu.Item></NavigationMenu.List></NavigationMenu.Root> },
  { name: "Combobox.Trigger", ui: (r, p) => <Combobox.Root disabled><Combobox.Label>l</Combobox.Label><Combobox.Input /><Combobox.Trigger aria-label="s" render={r()} {...p} /><Combobox.Popup><Combobox.List /></Combobox.Popup></Combobox.Root> },
  { name: "Combobox.Clear", ui: (r, p) => <Combobox.Root disabled defaultValue="a"><Combobox.Label>l</Combobox.Label><Combobox.Input /><Combobox.Clear aria-label="s" render={r()} {...p} /><Combobox.Popup><Combobox.List><Combobox.Option value="a">A</Combobox.Option></Combobox.List></Combobox.Popup></Combobox.Root> },
  { name: "Combobox.Option", tag: "div", ui: (r, p) => <Combobox.Root defaultOpen><Combobox.Label>l</Combobox.Label><Combobox.Input /><Combobox.Popup><Combobox.List><Combobox.Option disabled value="a" render={r("div")} {...p}>A</Combobox.Option></Combobox.List></Combobox.Popup></Combobox.Root> },
  { name: "Combobox.ChipRemove", ui: (r, p) => <Combobox.Root multiple disabled defaultValue={["a"]}><Combobox.Label>l</Combobox.Label><Combobox.Chips><Combobox.Chip value="a">A<Combobox.ChipRemove aria-label="r" render={r()} {...p} /></Combobox.Chip><Combobox.Input /></Combobox.Chips><Combobox.Popup><Combobox.List><Combobox.Option value="a">A</Combobox.Option></Combobox.List></Combobox.Popup></Combobox.Root> },
  { name: "MultiSelect.Trigger", ui: (r, p) => <MultiSelect.Root disabled><MultiSelect.Label>l</MultiSelect.Label><MultiSelect.Trigger render={r()} {...p}>t</MultiSelect.Trigger><MultiSelect.Popup><MultiSelect.List /></MultiSelect.Popup></MultiSelect.Root> },
  { name: "MultiSelect.Option", tag: "div", ui: (r, p) => <MultiSelect.Root defaultOpen><MultiSelect.Label>l</MultiSelect.Label><MultiSelect.Trigger>t</MultiSelect.Trigger><MultiSelect.Popup><MultiSelect.List><MultiSelect.Option disabled value="a" render={r("div")} {...p}>A</MultiSelect.Option></MultiSelect.List></MultiSelect.Popup></MultiSelect.Root> },
  { name: "NumberField.Increment", ui: (r, p) => <NumberField.Root disabled defaultValue={1}><NumberField.Label>l</NumberField.Label><NumberField.Input /><NumberField.Increment render={r()} {...p} /></NumberField.Root> },
  { name: "Form.Submit", ui: (r, p) => <Form.Root action={async () => {}}><Form.Submit disabled render={r()} {...p}>s</Form.Submit></Form.Root> },
  { name: "Toast.Action", ui: (r, p) => toast(() => <Toast.Action disabled render={r()} {...p} />), setup: addToast },
  { name: "Toast.Close", ui: (r, p) => toast(() => <Toast.Close disabled aria-label="c" render={r()} {...p} />), setup: addToast },
  { name: "Tooltip.Trigger (Root disabled)", ui: (r, p) => <Tooltip.Root disabled><Tooltip.Trigger render={r()} {...p}>t</Tooltip.Trigger><Tooltip.Popup>p</Tooltip.Popup></Tooltip.Root> },
  { name: "HoverCard.Trigger (Root disabled)", tag: "a", ui: (r, p) => <HoverCard.Root disabled><HoverCard.Trigger href="#a" render={r("a")} {...p}>t</HoverCard.Trigger><HoverCard.Popup>p</HoverCard.Popup></HoverCard.Root> },
  { name: "Slider.Track", tag: "div", ui: (r, p) => <Slider.Root disabled defaultValue={3}><Slider.Label>l</Slider.Label><Slider.Track render={r("div")} {...p}><Slider.Thumb /></Slider.Track></Slider.Root> },
];

const out: string[] = [];
for (const row of rows) {
  for (const [form, r] of Object.entries(forms)) {
    it(`${row.name} / ${form}`, async () => {
      manager = createToastManager();
      if (form !== "default" && r(row.tag) === undefined) return;
      const pass = form === "default" ? { "data-p": "", ...h() } : {};
      render(<>{row.ui(() => r(row.tag), { ...pass, "data-q": "" })}</>);
      await row.setup?.();
      await flushTasks(2);
      const el = document.querySelector<HTMLElement>("[data-p]");
      if (el === null) {
        out.push(`${row.name} | ${form} | NOT FOUND`);
        return;
      }
      calls = [];
      const attrs = `${el.tagName.toLowerCase()} disabled=${el.hasAttribute("disabled")} aria-disabled=${el.getAttribute("aria-disabled")}`;
      let notCancelled = true;
      await act(async () => {
        fireEvent.pointerDown(el);
        fireEvent.mouseDown(el);
        notCancelled = fireEvent.click(el);
        fireEvent.keyDown(el, { key: "Enter" });
        fireEvent.contextMenu(el);
      });
      out.push(`${row.name} | ${form} | ${attrs} | cancelled=${!notCancelled} | ran: ${calls.join(",")}`);
    });
  }
}
it("report", () => {
  expect(out.join("\n")).toBe("");
});
