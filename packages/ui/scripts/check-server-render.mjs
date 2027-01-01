// Checks the built package on the Node version that runs this script, without jsdom or a bundler:
// every entry point must import, and a few components must render on the server. CI runs it on
// Node 24, which has no global `Temporal`: touching `Temporal` at module scope fails here (#356).
import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";

const { exports } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const entries = Object.keys(exports).filter((entry) => entry !== "./package.json");
for (const entry of entries) {
  await import(`@funstack/ui${entry.slice(1)}`);
}

const { Button, Popover, Switch, Tabs } = await import("@funstack/ui");
const html = renderToString(
  h(
    "main",
    null,
    h(Button, null, "Save"),
    h(Switch, { "aria-label": "Wi-Fi", defaultChecked: true }),
    h(
      Popover.Root,
      null,
      h(Popover.Trigger, null, "Open"),
      h(Popover.Popup, { "aria-label": "Details" }, "Content"),
    ),
    h(
      Tabs.Root,
      { defaultValue: "a" },
      h(Tabs.List, { "aria-label": "Views" }, h(Tabs.Tab, { value: "a" }, "First")),
      h(Tabs.Panel, { value: "a" }, "Panel"),
    ),
  ),
);
const missing = ["Save", 'role="switch"', "Open", 'role="tab"', 'role="tabpanel"'].filter(
  (text) => !html.includes(text),
);
if (missing.length > 0) {
  console.error(`check-server-render: not in the HTML: ${missing.join(", ")}\n${html}`);
  process.exit(1);
}
console.log(
  `check-server-render: ${entries.length} entry points on Node ${process.version} (Temporal: ${typeof globalThis.Temporal})`,
);
