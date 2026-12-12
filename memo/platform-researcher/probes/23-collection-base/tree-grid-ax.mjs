// #319, 2026-12-12. Run: CHROME=<Chrome for Testing 159> node tree-grid-ax.mjs
// Chromium AX (CDP) for: ARIA tree with nested role=group (computed level / posinset / setsize),
// the same tree with only the visible slice rendered + explicit aria-level/posinset/setsize,
// nested <details> as a "tree", <table> with aria-sort with and without role=grid,
// treegrid rows, and listbox options with aria-setsize/posinset under content-visibility:auto.
import { createRequire } from "node:module";
const require = createRequire("/home/uhyo/repos/funstack-ui/packages/ui/package.json");
const pw = require("playwright");
const cases = {
  "aria tree, computed": `<ul role=tree aria-label=Files><li role=treeitem aria-expanded=true>src<ul role=group><li role=treeitem>a.ts</li><li role=treeitem aria-expanded=false>lib<ul role=group hidden><li role=treeitem>x.ts</li></ul></li></ul></li><li role=treeitem>README</li></ul>`,
  "aria tree, flat + explicit": `<div role=tree aria-label=Files><div role=treeitem aria-level=1 aria-posinset=1 aria-setsize=2 aria-expanded=true>src</div><div role=treeitem aria-level=2 aria-posinset=1 aria-setsize=2>a.ts</div><div role=treeitem aria-level=2 aria-posinset=2 aria-setsize=2 aria-expanded=false>lib</div><div role=treeitem aria-level=1 aria-posinset=2 aria-setsize=2>README</div></div>`,
  "nested details": `<details open><summary>src</summary><details><summary>lib</summary>x.ts</details><div>a.ts</div></details>`,
  "table aria-sort": `<table aria-label=T><thead><tr><th aria-sort=ascending><button>Name</button></th><th>Age</th></tr></thead><tbody><tr><td>Ann</td><td>3</td></tr></tbody></table>`,
  "table role=grid aria-sort": `<table role=grid aria-label=G><thead><tr><th aria-sort=descending>Name</th><th>Age</th></tr></thead><tbody><tr aria-selected=true><td>Ann</td><td>3</td></tr></tbody></table>`,
  "treegrid": `<table role=treegrid aria-label=TG><tbody><tr aria-level=1 aria-posinset=1 aria-setsize=1 aria-expanded=true><td>Inbox</td><td>3</td></tr><tr aria-level=2 aria-posinset=1 aria-setsize=1><td>Mail</td><td>1</td></tr></tbody></table>`,
  "listbox slice + setsize": `<div role=listbox aria-label=Big><div role=option aria-posinset=501 aria-setsize=10000>Item 501</div><div role=option aria-posinset=502 aria-setsize=10000>Item 502</div></div>`,
  "grid slice + rowcount": `<div role=grid aria-label=BigG aria-rowcount=10001><div role=row aria-rowindex=501><div role=gridcell>Row 500</div></div></div>`,
};
const keep = new Set(["tree", "treeitem", "group", "DisclosureTriangle", "details", "table", "grid", "treegrid", "row", "columnheader", "cell", "gridcell", "listbox", "option", "button", "rowgroup"]);
const engines = [["chromium", {}]];
if (process.env.CHROME) engines.push(["chrome-159", { executablePath: process.env.CHROME }]);
for (const [name, launch] of engines) {
  const b = await pw.chromium.launch(launch);
  console.log(`\n### ${name} ${b.version()}`);
  const p = await b.newPage();
  const cdp = await p.context().newCDPSession(p);
  for (const [label, html] of Object.entries(cases)) {
    await p.setContent(html);
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    const list = nodes.filter((n) => !n.ignored && keep.has(n.role?.value)).map((n) => `${n.role.value}"${(n.name?.value || "").slice(0, 20)}"${(n.properties || []).filter((x) => ["level", "expanded", "posinset", "setsize", "sort", "selected", "rowcount", "rowindex", "multiselectable"].includes(x.name)).map((x) => ` ${x.name}=${x.value.value}`).join("")}`);
    console.log(`[${label}]`, list.join(" | "));
  }
  // posinset/setsize via DOM-attribute-free query: CDP node properties for computed values
  await b.close();
}
