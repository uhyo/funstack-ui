// Run from packages/ui: node ../../memo/architect/probes-320/run.mjs [dev]
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(process.cwd() + "/");
const esbuild = require(join(here, "../../../node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild"));
const { chromium, firefox, webkit } = require("playwright");
const mode = process.argv.includes("dev") ? "development" : "production";
const out = mkdtempSync(join(tmpdir(), "probe-320-"));
const common = { bundle: true, jsx: "automatic", nodePaths: [join(process.cwd(), "node_modules")], define: { "process.env.NODE_ENV": JSON.stringify(mode) }, logLevel: "error" };
await esbuild.build({ ...common, entryPoints: [join(here, "client.jsx")], outfile: join(out, "client.js"), format: "iife" });
await esbuild.build({ ...common, entryPoints: [join(here, "server.jsx")], outfile: join(out, "server.mjs"), format: "esm", platform: "node", banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
const { render } = await import(pathToFileURL(join(out, "server.mjs")).href);
const { readFileSync } = await import("node:fs");
let clientJs = readFileSync(join(out, "client.js"), "utf8");
if (process.argv.includes("--trace")) {
  // Development bundle only: log React's decisions about the dehydrated boundary.
  const count = (s, sub) => s.split(sub).length - 1;
  const patch = (from, to) => { const n = count(clientJs, from); clientJs = clientJs.split(from).join(to); return n; };
  console.log("trace patches:",
    patch("} else if (18 === fiber.tag) {", "} else if (18 === fiber.tag) { console.log('[react] propagation marks a dehydrated boundary, lanes', renderLanes);"),
    patch("function retrySuspenseComponentWithoutHydrating(", "function retrySuspenseComponentWithoutHydrating() { console.log('[react] client-render the boundary (give up hydrating)'); return retrySuspenseComponentWithoutHydrating2.apply(null, arguments); }\n    function retrySuspenseComponentWithoutHydrating2("),
    patch("function getBumpedLaneForHydration(root2, renderLanes2) {", "function getBumpedLaneForHydration(root2, renderLanes2) { console.log('[react] dehydrated boundary reached with an update, render lanes', renderLanes2);"));
}
const all = ["sync-context", "other-context-sync", "optimistic-context", "layout-effect-context", "transition-context", "plain-transition-context", "deferred-context", "store", "store-in-layout-effect", "plain-state", "sync-context-no-outside-reader", "sync-context-reader-after", "optimistic-context-no-outside-reader", "layout-effect-context-no-outside-reader", "transition-context-no-outside-reader", "deferred-context-no-outside-reader", "part-store", "owner-sync-rerender", "owner-transition-rerender", "optimistic-store", "optimistic-store-reject"];
const only = process.argv.slice(2).filter((a) => a !== "dev" && !a.startsWith("--"));
const scenarios = only.length > 0 ? only : all;
const engines = process.argv.includes("--chromium") ? ["chromium"] : ["chromium", "firefox", "webkit"];
const snap = () => ({
  late: !!document.getElementById("late"),
  fb: !!document.getElementById("fb"),
  ctx: document.getElementById("ctx")?.textContent,
  store: document.getElementById("store")?.textContent,
  lateStore: document.getElementById("late-store")?.textContent,
  lateCtx: document.getElementById("late-ctx")?.textContent,
  plain: document.getElementById("root")?.dataset.plain,
  part: document.getElementById("part")?.dataset.v,
  owner: document.getElementById("owner")?.dataset.n,
  pending: document.getElementById("root")?.hasAttribute("data-pending"),
  lateRenders: window.__lateRenders ?? 0,
  errors: window.__errors.length,
});
const fmt = (s) => `late=${s.late ? "Y" : "-"} fallback=${s.fb ? "Y" : "-"} ctx=${s.ctx} store=${s.store} late(store,ctx)=${s.lateStore},${s.lateCtx} plain=${s.plain} part=${s.part} owner=${s.owner} pending=${s.pending ? "Y" : "-"} lateRenders=${s.lateRenders} errors=${s.errors}`;
console.log(`React ${require("react").version}, ${mode} build`);
for (const [name, type] of [["chromium", chromium], ["firefox", firefox], ["webkit", webkit]]) {
  if (!engines.includes(name)) continue;
  let browser;
  try { browser = await type.launch(); } catch { console.log(`\n# ${name}: cannot start`); continue; }
  console.log(`\n# ${name} ${browser.version()}`);
  for (const scenario of scenarios) {
    globalThis.__scenario = scenario;
    const html = render();
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><div id="app">${html}</div><script>window.__scenario=${JSON.stringify(scenario)}</script>`);
    // Watch for the fallback in every frame.
    await page.evaluate(() => {
      window.__sawFallback = false;
      const tick = () => { if (document.getElementById("fb")) window.__sawFallback = true; requestAnimationFrame(tick); };
      new MutationObserver(() => { if (document.getElementById("fb")) window.__sawFallback = true; }).observe(document.body, { childList: true, subtree: true });
      tick();
    });
    if (process.argv.includes("--trace")) page.on("console", (m) => { if (m.text().startsWith("[react]")) console.log("   ", m.text()); });
    await page.addScriptTag({ content: clientJs });
    await page.waitForTimeout(150);
    console.log(`\n## ${scenario}`);
    console.log("hydrated shell :", fmt(await page.evaluate(snap)));
    await page.evaluate((s) => window.__act[s](), scenario);
    await page.waitForTimeout(100);
    console.log("after action   :", fmt(await page.evaluate(snap)));
    await page.waitForTimeout(500);
    console.log("+500ms         :", fmt(await page.evaluate(snap)));
    await page.evaluate(() => window.__resolve());
    await page.waitForTimeout(200);
    console.log("after resolve  :", fmt(await page.evaluate(snap)));
    console.log("fallback ever shown:", await page.evaluate(() => window.__sawFallback), "| errors:", JSON.stringify(await page.evaluate(() => window.__errors)));
    await page.close();
  }
  await browser.close();
}
