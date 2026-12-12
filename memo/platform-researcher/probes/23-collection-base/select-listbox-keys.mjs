// #319, 2026-12-12. Run: node select-listbox-keys.mjs
// Follow-up to select-listbox.mjs: keyboard model of base-select listboxes with plain-text options
// vs rich options (with / without a nested <button>), typeahead in native listboxes, shift-click
// with the target option scrolled into view first. Chromium + Firefox.
import { createRequire } from "node:module";
const require = createRequire("/home/uhyo/repos/funstack-ui/packages/ui/package.json");
const pw = require("playwright");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const opts = ["Apple", "Banana", "Blueberry", "Cherry", "Date", "Elderberry", "Fig", "Grape"];
const content = (kind, o, i) => (kind === "plain" ? o : kind === "rich" ? `<span>*</span><b>${o}</b><small> d${i}</small>` : `<b>${o}</b><button type=button>x</button>`);
const html = (base, multiple, kind) => `<!doctype html><style>${base ? "select{appearance:base-select}" : ""} select{font:16px sans-serif;width:300px}</style>
<button id=before>before</button><select id=s ${multiple ? "multiple size=4" : "size=4"}>${opts.map((o, i) => `<option value="${o.toLowerCase()}">${content(kind, o, i)}</option>`).join("")}</select>`;
for (const [name, type] of [["chromium", pw.chromium], ["firefox", pw.firefox]]) {
  const b = await type.launch();
  console.log(`\n### ${name} ${b.version()}`);
  for (const base of [false, true]) for (const multiple of [false, true]) for (const kind of ["plain", "rich", "button"]) {
    if (name === "firefox" && base) continue;
    if (!base && kind !== "plain" && name === "chromium") continue;
    const p = await b.newPage();
    await p.setContent(html(base, multiple, kind));
    const st = () => p.evaluate(() => { const a = document.activeElement; return `sel=${[...s.selectedOptions].map((o) => o.value).join(",") || "-"} focus=${a.tagName}${a.tagName === "OPTION" ? ":" + a.value : ""} fv=${a.matches(":focus-visible")}`; });
    const label = `[base=${base} ${multiple ? "multiple" : "single"} ${kind}]`;
    await p.focus("#before");
    await p.keyboard.press("Tab");
    const out = [`Tab:${await st()}`];
    for (const k of ["ArrowDown", "ArrowDown", "Space", "ArrowDown", "Shift+ArrowDown", "Home", "c", "End"]) { await p.keyboard.press(k); await wait(20); out.push(`${k}:${await st()}`); }
    await p.keyboard.press("Home"); await wait(700);
    await p.keyboard.type("bl", { delay: 60 }); await wait(20); out.push(`type-bl:${await st()}`);
    console.log(label, "\n  " + out.join("\n  "));
    // mouse with scrollIntoView
    const click = async (i, mod) => {
      await p.evaluate((i) => s.options[i].scrollIntoView({ block: "nearest" }), i);
      const box = await (await p.$(`option:nth-child(${i + 1})`)).boundingBox();
      if (mod) await p.keyboard.down(mod);
      await p.mouse.click(box.x + 10, box.y + box.height / 2);
      if (mod) await p.keyboard.up(mod);
      await wait(20);
      return st();
    };
    await p.evaluate(() => { for (const o of s.options) o.selected = false; });
    console.log("  mouse: click0", await click(0), "| click2", await click(2), "| shift-click4", await click(4, "Shift"), "| ctrl-click0", await click(0, "Control"));
    await p.close();
  }
  await b.close();
}
