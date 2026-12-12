// Plain DOM, no library. Run from packages/ui: node ../../memo/architect/probes-311/probe.mjs
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/");
const { chromium, firefox, webkit } = require("playwright");
const html = `<button id=t>t</button><div id=p popover><input id=i></div>
<div id=a popover><button id=ta>ta</button><dialog id=inner><button>x</button></dialog></div>
<div id=b popover>b</div>
<dialog id=d><button id=ok>ok</button></dialog>`;
const run = async (page, prehide, modal) =>
  page.evaluate(async ([prehide, modal]) => {
    const $ = (id) => document.getElementById(id);
    const log = [];
    for (const id of ["p", "a", "b", "d", "inner"])
      for (const type of ["beforetoggle", "toggle"])
        $(id).addEventListener(type, (e) => { if (e.target === $(id)) log.push(`${id}:${type}:${e.newState}:dOpen=${$("d").open}`); });
    $("t").focus();
    $("p").showPopover({ source: $("t") });
    $("i").focus();
    await new Promise((r) => setTimeout(r, 50));
    log.length = 0;
    if (prehide) $("p").hidePopover();
    log.push(`active before show: ${document.activeElement.id || document.activeElement.tagName}`);
    if (modal) $("d").showModal(); else $("d").show();
    log.push(`p open after show: ${$("p").matches(":popover-open")}`);
    await new Promise((r) => setTimeout(r, 50));
    $("d").close();
    await new Promise((r) => setTimeout(r, 50));
    log.push(`active after close: ${document.activeElement.id || document.activeElement.tagName}`);
    // nested: dialog inside popover a, b shown from inside a (source), dialog 'inner' in a
    $("a").showPopover();
    $("b").showPopover({ source: $("ta") });
    await new Promise((r) => setTimeout(r, 50));
    log.push("-- inner.show() with a > b open");
    $("inner").show();
    log.push(`a open: ${$("a").matches(":popover-open")}, b open: ${$("b").matches(":popover-open")}`);
    await new Promise((r) => setTimeout(r, 50));
    return log;
  }, [prehide, modal]);
for (const [name, type] of [["chromium", chromium], ["firefox", firefox], ["webkit", webkit]]) {
  let browser;
  try { browser = await type.launch(); } catch (e) { console.log(name, "cannot start"); continue; }
  for (const prehide of [false, true]) for (const modal of [true, false]) {
    const page = await browser.newPage();
    await page.setContent(html);
    console.log(`\n## ${name} prehide=${prehide} modal=${modal}`);
    console.log((await run(page, prehide, modal)).join("\n"));
    await page.close();
  }
  await browser.close();
}
