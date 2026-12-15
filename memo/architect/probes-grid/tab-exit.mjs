// Plain DOM. Run from packages/ui: node ../../memo/architect/probes-grid/tab-exit.mjs
// Q1: can a keydown handler for Tab move focus to a sentinel so the default Tab leaves the grid,
//     skipping the tabbable content of the other cells?
// Q2: does <table role=grid> keep working rows/cells DOM APIs with colspan (cellIndex)?
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/");
const { chromium, firefox, webkit } = require("playwright");
const html = `<button id=before>before</button>
<div id=root><table id=t role=grid tabindex=0>
<thead><tr><th tabindex=-1 id=h0><button id=sort>Name</button></th><th tabindex=-1>Role</th></tr></thead>
<tbody>
<tr><td tabindex=-1 id=c00><a href="#a" id=l0>Ann</a></td><td tabindex=-1 id=c01><button id=b0>edit</button></td></tr>
<tr><td tabindex=-1 id=c10><a href="#b" id=l1>Bob</a></td><td tabindex=-1 id=c11><button id=b1>edit</button></td></tr>
<tr><td tabindex=-1 id=c20 colspan=2><input id=i2></td></tr>
</tbody></table><span id=end tabindex=-1></span></div>
<button id=after>after</button>`;
for (const [name, type] of [["chromium", chromium], ["firefox", firefox], ["webkit", webkit]]) {
  let browser;
  try { browser = await type.launch(); } catch { console.log(`# ${name}: cannot start`); continue; }
  const page = await browser.newPage();
  await page.setContent(html);
  await page.evaluate(() => {
    const t = document.getElementById("t"), end = document.getElementById("end");
    t.addEventListener("keydown", (e) => {
      if (e.key !== "Tab" || !e.target.matches("td,th")) return; // only from a cell, not from inside
      if (e.shiftKey) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
      else end.focus({ preventScroll: true });
    });
    t.addEventListener("focusin", () => (t.tabIndex = -1));
    t.addEventListener("focusout", (e) => { if (!t.contains(e.relatedTarget) && e.relatedTarget !== end) t.tabIndex = 0; });
  });
  const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
  const out = [];
  await page.focus("#c00"); await page.keyboard.press("Tab"); out.push(`Tab from cell c00 -> ${await active()}`);
  await page.focus("#c10"); await page.keyboard.press("Shift+Tab"); out.push(`Shift+Tab from cell c10 -> ${await active()}`);
  await page.focus("#l0"); await page.keyboard.press("Tab"); out.push(`Tab from link inside c00 (native) -> ${await active()}`);
  await page.focus("#before"); await page.keyboard.press("Tab"); out.push(`Tab from before -> ${await active()}`);
  out.push("cellIndex of c20 / cells in row 3 / colSpan: " + await page.evaluate(() => { const c = document.getElementById("c20"); return `${c.cellIndex} / ${c.parentElement.cells.length} / ${c.colSpan}`; }));
  out.push("table.rows: " + await page.evaluate(() => document.getElementById("t").rows.length));
  console.log(`# ${name} ${browser.version()}\n` + out.join("\n"));
  await browser.close();
}
