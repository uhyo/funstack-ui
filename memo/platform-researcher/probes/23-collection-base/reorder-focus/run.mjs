// #319, 2026-12-12. Run: node run.mjs. Keyed-list reorder in React 19.3.1 with the moved item focused:
// does focus survive (React moves DOM nodes with insertBefore, not moveBefore)?
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/uhyo/repos/funstack-ui/packages/ui/package.json");
const pw = require("playwright");
const esbuild = require("/home/uhyo/repos/funstack-ui/node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild");
const r = await esbuild.build({ entryPoints: [new URL("./app.jsx", import.meta.url).pathname], bundle: true, write: false, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, nodePaths: ["/home/uhyo/repos/funstack-ui/node_modules/.pnpm/react-dom@19.3.1_react@19.3.1/node_modules", "/home/uhyo/repos/funstack-ui/node_modules/.pnpm/react@19.3.1/node_modules"] });
const js = r.outputFiles[0].text;
for (const [name, type] of [["chromium", pw.chromium], ["firefox", pw.firefox]]) {
  const b = await type.launch();
  const p = await b.newPage();
  console.log(`### ${name} ${b.version()} moveBefore in Element.prototype: ${await p.evaluate(() => "moveBefore" in Element.prototype)}`);
  for (const [focus, from, to] of [["C", 2, 1], ["C", 2, 3], ["A", 0, 4], ["E", 4, 0], ["B", 3, 1]]) {
    await p.setContent(`<div id=root></div>`);
    await p.addScriptTag({ content: js });
    await p.waitForFunction(() => window.__move);
    await p.focus(`#${focus}`);
    await p.evaluate(() => { window.blurs = 0; document.addEventListener("focusout", () => blurs++, true); });
    await p.evaluate(([f, t]) => window.__move(f, t), [from, to]);
    const res = await p.evaluate(() => ({ order: [...document.querySelectorAll("button")].map((x) => x.id).join(""), active: document.activeElement.id || document.activeElement.tagName, blurs }));
    console.log(`focus ${focus}, move ${from}->${to}: order=${res.order} active=${res.active} focusout=${res.blurs}`);
  }
  await b.close();
}
