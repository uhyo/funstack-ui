// #255 composition probe (run as audit.test.tsx). Two clicks per row; the log is what the
// outer Root or the inner Button was asked to do.
import { act, fireEvent, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it } from "vitest";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Menu } from "../menu/index.js";
import { Popover } from "../popover/index.js";
import { Tabs } from "../tabs/index.js";
import { Toggle } from "../toggle/index.js";
import { Toolbar } from "../toolbar/index.js";
import { flushTasks } from "../__tests__/helpers.js";

let log: string[] = [];
const open = (o: boolean) => {
  log.push(`open ${o}`);
};
const inMenu = (node: ReactNode) => (
  <Menu.Root defaultOpen>
    <Menu.Trigger>t</Menu.Trigger>
    <Menu.Popup aria-label="m">{node}</Menu.Popup>
  </Menu.Root>
);
const rows: [string, () => ReactNode][] = [
  ["Dialog.Trigger(library) > Menu.Item disabled", () => inMenu(<Dialog.Root openChangeAction={open}><Dialog.Trigger render={<Menu.Item disabled data-p="" />}>i</Dialog.Trigger><Dialog.Popup>p</Dialog.Popup></Dialog.Root>)],
  ["Menu.Item disabled > Dialog.Trigger(library)", () => inMenu(<Dialog.Root openChangeAction={open}><Menu.Item disabled data-p="" render={<Dialog.Trigger />}>i</Menu.Item><Dialog.Popup>p</Dialog.Popup></Dialog.Root>)],
  ["Dialog.Trigger(library) > Button disabled focusableWhenDisabled", () => <Dialog.Root openChangeAction={open}><Dialog.Trigger render={<Button disabled focusableWhenDisabled data-p="" />}>i</Dialog.Trigger><Dialog.Popup>p</Dialog.Popup></Dialog.Root>],
  ["Dialog.Trigger(JS-free) > Button disabled focusableWhenDisabled", () => <Dialog.Root><Dialog.Trigger render={<Button disabled focusableWhenDisabled data-p="" />}>i</Dialog.Trigger><Dialog.Popup>p</Dialog.Popup></Dialog.Root>],
  ["Toolbar: Popover.Trigger(library) > Toggle disabled", () => <Toolbar.Root aria-label="t"><Popover.Root openChangeAction={open}><Popover.Trigger render={<Toggle disabled data-p="" />}>i</Popover.Trigger><Popover.Popup>p</Popover.Popup></Popover.Root></Toolbar.Root>],
  ["Dialog.Trigger(library) > Button pending ignore", () => <Dialog.Root openChangeAction={open}><Dialog.Trigger render={<Button whilePending="ignore" action={() => new Promise(() => {})} data-p="" />}>i</Dialog.Trigger><Dialog.Popup>p</Dialog.Popup></Dialog.Root>],
  ["Dialog.Trigger(library) disabled > Button action", () => <Dialog.Root openChangeAction={open}><Dialog.Trigger disabled render={<Button action={() => { log.push("button action"); }} data-p="" />}>i</Dialog.Trigger><Dialog.Popup>p</Dialog.Popup></Dialog.Root>],
  ["Dialog.Trigger(library) > Tabs.Tab disabled", () => <Tabs.Root defaultValue="b"><Tabs.List aria-label="l"><Dialog.Root openChangeAction={open}><Dialog.Trigger render={<Tabs.Tab value="a" disabled data-p="" />}>i</Dialog.Trigger><Dialog.Popup>p</Dialog.Popup></Dialog.Root><Tabs.Tab value="b">b</Tabs.Tab></Tabs.List></Tabs.Root>],
];
const out: string[] = [];
for (const [name, ui] of rows) {
  it(name, async () => {
    log = [];
    render(<>{ui()}</>);
    await flushTasks(2);
    const el = document.querySelector<HTMLElement>("[data-p]")!;
    const attrs = () =>
      `disabled=${el.hasAttribute("disabled")} aria-disabled=${el.getAttribute("aria-disabled")} commandfor=${el.getAttribute("commandfor")}`;
    const before = attrs();
    let notCancelled = true;
    await act(async () => {
      notCancelled = fireEvent.click(el);
    });
    await flushTasks(2);
    const first = log.join(",");
    log = [];
    await act(async () => {
      fireEvent.click(el);
    });
    await flushTasks(2);
    out.push(`${name} | ${before} | cancelled=${!notCancelled} | 1st: ${first} | 2nd: ${log.join(",")} | after: ${attrs()}`);
  });
}
it("report", () => {
  expect(out.join("\n")).toBe("");
});
