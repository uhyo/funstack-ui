// #319, 2026-12-12. Run: node run.mjs [chrome path]
// 10k-row grid in React 19.3.1 (production): all rows mounted (plain), all rows with
// `content-visibility: auto` + `contain-intrinsic-size: auto 32px` (cv), JS windowing (window).
// N=<rows> env overrides 10000. Measures mount, a one-row selection update, jump to the end, window.find(), Chromium AX row count.
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
const require = createRequire("/home/uhyo/repos/funstack-ui/packages/ui/package.json");
const pw = require("playwright");
const esbuild = require("/home/uhyo/repos/funstack-ui/node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild");
const out = process.env.OUT || "/tmp/claude-1000/-home-uhyo-repos-funstack-ui/01b83cbb-97d7-446d-9d05-aa3c71dd9753/scratchpad/virt";
mkdirSync(out, { recursive: true });
await esbuild.build({ entryPoints: [new URL("./app.jsx", import.meta.url).pathname], bundle: true, minify: true, outfile: `${out}/app.js`, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, nodePaths: ["/home/uhyo/repos/funstack-ui/node_modules/.pnpm/react-dom@19.3.1_react@19.3.1/node_modules", "/home/uhyo/repos/funstack-ui/node_modules/.pnpm/react@19.3.1/node_modules"] });
const css = `#grid{height:400px;overflow:auto;font:14px sans-serif;contain:strict;width:600px}
.row{display:grid;grid-template-columns:1fr 2fr 1fr;height:32px;align-items:center}
#grid.cv .row{content-visibility:auto;contain-intrinsic-size:auto 32px}`;
writeFileSync(`${out}/index.html`, `<!doctype html><style>${css}</style><div id=root></div><script src="app.js"></script>`);
const http = await import("node:http");
const fs = await import("node:fs");
const server = http.createServer((req, res) => { const f = req.url.split("?")[0].replace(/^\/$/, "/index.html"); try { res.end(fs.readFileSync(out + f)); } catch { res.statusCode = 404; res.end(); } }).listen(0);
const port = server.address().port;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const engines = [["chromium", pw.chromium, {}], ["firefox", pw.firefox, {}]];
if (process.argv[2]) engines.push(["chrome-159", pw.chromium, { executablePath: process.argv[2] }]);
for (const [name, type, launch] of engines) {
  const b = await type.launch(launch);
  console.log(`\n### ${name} ${b.version()}`);
  for (const mode of ["plain", "cv", "window"]) {
    const res = [];
    for (let rep = 0; rep < 3; rep++) {
      const p = await b.newPage();
      await p.goto(`http://localhost:${port}/?mode=${mode}&n=${process.env.N || 10000}`);
      await p.waitForFunction(() => window.__mount, null, { timeout: 60000 });
      const m = await p.evaluate(() => window.__mount);
      const upd = await p.evaluate(() => new Promise((r) => { const t = performance.now(); window.__select(5000); requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now() - t))); }));
      const jump = await p.evaluate(() => new Promise((r) => { const g = document.getElementById("grid"); const t = performance.now(); g.scrollTop = g.scrollHeight; requestAnimationFrame(() => requestAnimationFrame(() => r({ ms: performance.now() - t, scrollHeight: g.scrollHeight }))); }));
      await wait(100);
      const lastVisible = await p.evaluate(() => { const g = document.getElementById("grid").getBoundingClientRect(); const el = document.elementFromPoint(g.left + 20, g.bottom - 10); return el?.closest("[role=row]")?.dataset.id ?? el?.tagName; });
      const find = await p.evaluate(() => { const g = document.getElementById("grid"); g.scrollTop = 0; window.getSelection().removeAllRanges(); return typeof window.find === "function" ? window.find("user7777@example.com") : "n/a"; });
      await wait(100);
      const afterFind = await p.evaluate(() => { const s = window.getSelection(); const row = s.anchorNode?.parentElement?.closest("[role=row]")?.dataset.id; return `${row ?? "-"}@scrollTop=${Math.round(document.getElementById("grid").scrollTop)}`; });
      let axRows = "n/a";
      if (name !== "firefox" && rep === 0) {
        const cdp = await p.context().newCDPSession(p);
        await p.evaluate(() => { document.getElementById("grid").scrollTop = 0; });
        await wait(100);
        const { nodes } = await cdp.send("Accessibility.getFullAXTree");
        const rowsAx = nodes.filter((n) => !n.ignored && n.role?.value === "row");
        const r7777 = rowsAx.find((n) => (n.name?.value || "").includes("Row 7777 "));
        axRows = `${rowsAx.length} (row 7777 in AX: ${!!r7777})`;
      }
      res.push({ mount: Math.round(m.commit), painted: Math.round(m.painted), nodes: m.nodes, update: Math.round(upd), jump: Math.round(jump.ms), h: jump.scrollHeight, lastVisible, find, afterFind, axRows });
      await p.close();
    }
    console.log(mode.padEnd(7), JSON.stringify(res[0]));
    for (const r of res.slice(1)) console.log("       ", `mount=${r.mount} painted=${r.painted} update=${r.update} jump=${r.jump}`);
  }
  await b.close();
}
server.close();
