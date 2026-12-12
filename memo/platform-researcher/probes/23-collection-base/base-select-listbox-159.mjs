// #319, 2026-12-12. Run: CHROME=<path to Chrome for Testing> node base-select-listbox-159.mjs
// base-select listbox keyboard in the current stable Chrome (159) and Playwright's Chromium:
// Tab entry (nothing selected / one selected), arrows after a click, Space, Shift+Arrow, Ctrl+A,
// typeahead, roving focus on <option>, AX of the focused option.
import { createRequire } from "node:module";
const require = createRequire("/home/uhyo/repos/funstack-ui/packages/ui/package.json");
const pw = require("playwright");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const opts = ["Apple", "Banana", "Blueberry", "Cherry", "Date"];
const html = (multiple, preselect) => `<!doctype html><style>select{appearance:base-select;font:16px sans-serif;width:300px}</style>
<button id=before>before</button><select id=s ${multiple ? "multiple" : "size=5"}>${opts.map((o, i) => `<option value="${o.toLowerCase()}" ${preselect && i === 2 ? "selected" : ""}><b>${o}</b> <small>rich ${i}</small></option>`).join("")}</select><button id=after>after</button>`;
const targets = [["playwright-chromium", {}]];
if (process.env.CHROME) targets.push(["chrome-for-testing", { executablePath: process.env.CHROME }]);
for (const [name, launch] of targets) {
  const b = await pw.chromium.launch(launch);
  console.log(`\n### ${name} ${b.version()}`);
  for (const multiple of [false, true]) for (const preselect of [false, true]) {
    const p = await b.newPage();
    await p.setContent(html(multiple, preselect));
    const st = () => p.evaluate(() => { const a = document.activeElement; return `sel=${[...s.selectedOptions].map((o) => o.value).join(",") || "-"} focus=${a.tagName}${a.tagName === "OPTION" ? ":" + a.value : a.id ? "#" + a.id : ""} fv=${a.matches(":focus-visible")}`; });
    const label = `[${multiple ? "multiple" : "size=5"} preselect=${preselect}]`;
    await p.focus("#before");
    const out = [];
    for (const k of ["Tab", "ArrowDown", "ArrowDown", "Space", "ArrowDown", "Shift+ArrowDown", "End", "Home", "Control+a", "b", "Tab", "Shift+Tab"]) { await p.keyboard.press(k); await wait(30); out.push(`${k}: ${await st()}`); }
    // after mouse click
    const box = await (await p.$("option:nth-child(1)")).boundingBox();
    await p.mouse.click(box.x + 10, box.y + box.height / 2); await wait(30);
    out.push(`click Apple: ${await st()}`);
    for (const k of ["ArrowDown", "ArrowDown", "Space", "Shift+ArrowDown", "c", "Tab", "Shift+Tab"]) { await p.keyboard.press(k); await wait(30); out.push(`${k}: ${await st()}`); }
    const cdp = await p.context().newCDPSession(p);
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    const f = nodes.find((n) => (n.properties || []).some((x) => x.name === "focused" && x.value.value));
    out.push(`AX focused: ${f?.role?.value} "${f?.name?.value}" ${(f?.properties || []).map((x) => `${x.name}=${JSON.stringify(x.value.value)}`).join(" ")}`);
    console.log(label + "\n  " + out.join("\n  "));
    await p.close();
  }
  await b.close();
}
