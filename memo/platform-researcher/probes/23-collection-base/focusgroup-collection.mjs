// #319, 2026-12-12. Run: CHROME=<Chrome for Testing 159> node focusgroup-collection.mjs
// focusgroup for collections in Chromium: `listbox` on generic divs (role inference, arrows, Home/End,
// All items carry tabindex=0 (a first run with roving -1 showed tabindex=-1 items are skipped).
// PageDown, typeahead, aria-disabled, hidden items, memory, removal of the focused item, a nested
// interactive element), and `grid` (FocusgroupV2, experimental) on a <table> with the flag enabled.
import { createRequire } from "node:module";
const require = createRequire("/home/uhyo/repos/funstack-ui/packages/ui/package.json");
const pw = require("playwright");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const listbox = `<!doctype html><button id=before>before</button>
<div id=lb focusgroup="listbox" aria-label="Fruit">
  <div tabindex=0 id=apple>Apple</div><div tabindex=0 id=banana>Banana</div><div tabindex=0 id=blueberry aria-disabled="true">Blueberry</div>
  <div tabindex=0 id=cherry hidden>Cherry</div><div tabindex=0 id=date>Date <button id=inner>x</button></div><div tabindex=0 id=fig>Fig</div>
</div><button id=after>after</button>`;
const grid = `<!doctype html><button id=before>before</button>
<table id=g role=grid focusgroup="grid" aria-label="People"><thead><tr><th tabindex=0 id=h1>Name</th><th tabindex=0 id=h2>Age</th></tr></thead>
<tbody><tr><td tabindex=0 id=a1>Ann</td><td tabindex=0 id=a2>31</td></tr><tr><td tabindex=0 id=b1>Bob</td><td tabindex=0 id=b2>42</td></tr><tr><td tabindex=0 id=c1>Cy</td><td tabindex=0 id=c2>27</td></tr></tbody></table><button id=after>after</button>`;
const targets = [["playwright-chromium", {}]];
if (process.env.CHROME) targets.push(["chrome-for-testing", { executablePath: process.env.CHROME }], ["chrome-for-testing +FocusgroupV2", { executablePath: process.env.CHROME, args: ["--enable-blink-features=FocusgroupV2"] }]);
for (const [name, launch] of targets) {
  const b = await pw.chromium.launch(launch);
  console.log(`\n### ${name} ${b.version()}`);
  const p = await b.newPage();
  const at = () => p.evaluate(() => document.activeElement.id || document.activeElement.tagName);
  await p.setContent(listbox);
  console.log("focusGroup in prototype:", await p.evaluate(() => "focusGroup" in HTMLElement.prototype), "lb.focusGroup =", JSON.stringify(await p.evaluate(() => lb.focusGroup)));
  const cdp = await p.context().newCDPSession(p);
  const ax = async () => {
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    return nodes.filter((n) => !n.ignored && ["listbox", "option", "generic", "grid", "row", "cell", "gridcell", "columnheader", "table"].includes(n.role?.value) && n.name?.value).map((n) => `${n.role.value}"${n.name.value}"${(n.properties || []).filter((x) => ["selected", "disabled", "posinset", "setsize", "level"].includes(x.name)).map((x) => ` ${x.name}=${x.value.value}`).join("")}`).join(" | ");
  };
  console.log("AX:", await ax());
  await p.focus("#before");
  const seq = [];
  for (const k of ["Tab", "ArrowDown", "ArrowDown", "ArrowDown", "Tab", "Shift+Tab", "ArrowUp", "End", "Home", "f", "PageDown", "ArrowRight", "ArrowDown", "ArrowDown"]) { await p.keyboard.press(k); await wait(20); seq.push(`${k}->${await at()}`); }
  console.log("listbox keys:", seq.join(", "));
  // removal of the focused item
  await p.focus("#banana");
  await p.evaluate(() => { window.fr = []; document.addEventListener("focusreset", () => fr.push("focusreset")); banana.remove(); });
  await wait(50);
  console.log("after removing focused item: activeElement =", await p.evaluate(() => document.activeElement.tagName), "focusreset events:", await p.evaluate(() => fr.join()) || "none");
  await p.keyboard.press("Tab"); await wait(20);
  console.log("Tab after removal ->", await at());
  // grid
  await p.setContent(grid);
  console.log("grid AX:", await ax());
  await p.focus("#before");
  const gs = [];
  for (const k of ["Tab", "ArrowRight", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowUp", "ArrowUp", "ArrowUp", "End", "Home", "Control+End", "Control+Home", "PageDown"]) { await p.keyboard.press(k); await wait(20); gs.push(`${k}->${await at()}`); }
  console.log("grid keys:", gs.join(", "));
  await b.close();
}
