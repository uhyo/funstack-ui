// Probe app for issue #231: rendered on the server (node) and hydrated in the browser.
import { useEffect, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { Combobox } from "@ui/combobox/index.js";
import { NumberField } from "@ui/number-field/index.js";
import { Tabs } from "@ui/tabs/index.js";
import { Menu } from "@ui/menu/index.js";
import { Slider } from "@ui/slider/index.js";
import { Popover } from "@ui/popover/index.js";
import { CSPProvider } from "@ui/csp/index.js";

const LIB: CSSProperties = { positionArea: "bottom", color: "rgb(255, 0, 0)", minWidth: "40px" };
const noop = () => () => {};

export function Raw() {
  const [n, setN] = useState(0);
  const [late, setLate] = useState(false);
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  useEffect(() => setLate(true), []);
  return (
    <CSPProvider nonce="abc">
      {/* B: a style present in the server HTML */}
      <div id="b" style={{ ...LIB, minWidth: `${40 + n}px` }} data-n={n}>b</div>
      {/* C1: style only after an effect flipped state */}
      <div id="c1" style={late ? LIB : undefined}>c1</div>
      {/* C2: style only once useSyncExternalStore reports the client snapshot */}
      <div id="c2" style={hydrated ? LIB : undefined}>c2</div>
      {/* D: hoisted nonce'd style keyed by a data attribute */}
      <style href="probe/d" precedence="probe" nonce="abc">
        {"[data-probe-d]{color:rgb(0, 0, 255);position-area:bottom}"}
      </style>
      <div id="d" data-probe-d="">d</div>
      <button id="inc" onClick={() => setN((v) => v + 1)}>inc</button>
    </CSPProvider>
  );
}

export function Library() {
  return (
    <CSPProvider nonce="abc">
      <Combobox.Root items={["a", "b"]}>
        <Combobox.Input aria-label="c" />
        <Combobox.Popup className="combobox-popup">
          <Combobox.List>{(item: string) => <Combobox.Option key={item} value={item}>{item}</Combobox.Option>}</Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
      <NumberField.Root name="n" defaultValue={3}>
        <NumberField.Input aria-label="n" className="nf" />
      </NumberField.Root>
      <Tabs.Root defaultValue="a">
        <Tabs.List>
          <Tabs.Tab value="a" className="tab">A</Tabs.Tab>
          <Tabs.Tab value="b" className="tab">B</Tabs.Tab>
          <Tabs.Indicator className="indicator" />
        </Tabs.List>
        <Tabs.Panel value="a">a</Tabs.Panel>
        <Tabs.Panel value="b">b</Tabs.Panel>
      </Tabs.Root>
      <Menu.Root>
        <Menu.ContextTrigger className="ctx">row</Menu.ContextTrigger>
        <Menu.Popup aria-label="Row" keepMounted className="menu">
          <Menu.Item>Open</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
      <Slider.Root defaultValue={30} className="slider">
        <Slider.Track className="track">
          <Slider.Thumb aria-label="s" className="thumb" />
        </Slider.Track>
      </Slider.Root>
      <Popover.Root>
        <Popover.Trigger>p</Popover.Trigger>
        <Popover.Popup className="popover" aria-label="p">p</Popover.Popup>
      </Popover.Root>
    </CSPProvider>
  );
}

/** The whole document, so the server and the client render the same tree (same `useId`s). */
export function Document({ which }: { which: "raw" | "library" }) {
  return (
    <html data-app={which}>
      <head />
      <body>
        <div id="root">{which === "raw" ? <Raw /> : <Library />}</div>
      </body>
    </html>
  );
}
