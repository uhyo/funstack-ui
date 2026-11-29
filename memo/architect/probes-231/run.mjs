// Issue #231 probe: what a strict CSP does to server-rendered `style` attributes, per engine, and
// how React 19.3 hydrates the result.
//   REPO=/path/to/checkout-with-node_modules node memo/architect/probes-231/run.mjs
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.env.REPO ?? path.resolve(here, "../../..");
const ui = path.join(repo, "packages/ui");
const require = createRequire(path.join(ui, "package.json"));
const pnpm = path.join(repo, "node_modules/.pnpm");
const esbuildDir = fs.readdirSync(pnpm).find((d) => d.startsWith("esbuild@"));
const esbuild = require(path.join(pnpm, esbuildDir, "node_modules/esbuild"));
const { chromium, firefox, webkit } = require("playwright");

const out = fs.mkdtempSync(path.join(os.tmpdir(), "probe-231-"));
const common = {
  bundle: true,
  format: "esm",
  jsx: "automatic",
  alias: { "@ui": path.join(ui, "src") },
  nodePaths: [path.join(ui, "node_modules")],
  define: { "process.env.NODE_ENV": '"development"' },
  logLevel: "error",
};
await esbuild.build({ ...common, entryPoints: [path.join(here, "client.tsx")], outfile: path.join(out, "client.js"), platform: "browser" });
await esbuild.build({
  ...common,
  entryPoints: [path.join(here, "server.tsx")],
  outfile: path.join(out, "server.mjs"),
  platform: "node",
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
const { renderApp } = await import(pathToFileURL(path.join(out, "server.mjs")).href);
const clientJs = fs.readFileSync(path.join(out, "client.js"), "utf8");

const CSP = "default-src 'none'; script-src 'nonce-abc'; style-src 'nonce-abc'";
const plain = `<!doctype html><html><head><style nonce="abc">.x{}</style></head><body>
<div id="a" style="position-area: bottom; color: rgb(255, 0, 0); --v: 3">a</div>
<div id="e" style="">empty</div><div id="n">none</div></body></html>`;

const report = {};
for (const [name, type] of [["chromium", chromium], ["firefox", firefox], ["webkit", webkit]]) {
  let browser;
  try {
    browser = await type.launch();
  } catch (e) {
    report[name] = `not launched: ${String(e).slice(0, 400)}`;
    continue;
  }
  const r = (report[name] = { version: browser.version() });
  const context = await browser.newContext();
  const pages = { "/plain": plain, "/raw": await renderApp("raw"), "/library": await renderApp("library") };
  r.serverStyleAttributes = { raw: count(pages["/raw"]), library: count(pages["/library"]) };
  let gate = Promise.withResolvers();
  await context.route("http://probe.test/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/client.js") {
      // Held back so the page can be read before hydration.
      return gate.promise.then(() => route.fulfill({ contentType: "text/javascript", body: clientJs }));
    }
    return route.fulfill({ contentType: "text/html", headers: { "content-security-policy": CSP }, body: pages[url.pathname] });
  });

  // A. A blocked attribute, no script.
  {
    const page = await context.newPage();
    const log = collect(page);
    await page.goto("http://probe.test/plain");
    r.plain = await page.evaluate(() => {
      const read = (id) => {
        const el = document.getElementById(id);
        return {
          hasAttribute: el.hasAttribute("style"),
          getAttribute: el.getAttribute("style"),
          outerHTML: el.outerHTML,
          cssText: el.style.cssText,
          length: el.style.length,
          computedColor: getComputedStyle(el).color,
        };
      };
      const a = read("a");
      // A CSSOM write after the block: allowed?
      const el = document.getElementById("a");
      el.style.setProperty("color", "rgb(0, 128, 0)");
      const afterCssom = { getAttribute: el.getAttribute("style"), computedColor: getComputedStyle(el).color };
      // setAttribute("style") from script: governed by style-src-attr.
      const n = document.getElementById("n");
      n.setAttribute("style", "color: rgb(255, 0, 0)");
      const afterSetAttribute = { getAttribute: n.getAttribute("style"), computedColor: getComputedStyle(n).color };
      return { a, afterCssom, afterSetAttribute };
    });
    r.plain.console = log.splice(0);
    await page.close();
  }

  // B-D. React hydration over blocked attributes, and the candidates.
  {
    const page = await context.newPage();
    const log = collect(page);
    gate = Promise.withResolvers();
    await page.goto("http://probe.test/raw", { waitUntil: "commit" });
    await page.waitForSelector("#inc");
    const before = await page.evaluate(() => ({
      b: document.getElementById("b").getAttribute("style"),
      dColor: getComputedStyle(document.getElementById("d")).color,
      dStyleAttr: document.getElementById("d").hasAttribute("style"),
    }));
    gate.resolve();
    await page.waitForFunction(() => window.__hydrated === true);
    await page.waitForTimeout(300);
    const read = () =>
      page.evaluate(() =>
        Object.fromEntries(
          ["b", "c1", "c2", "d"].map((id) => {
            const el = document.getElementById(id);
            return [id, { attr: el.getAttribute("style"), color: getComputedStyle(el).color, minWidth: getComputedStyle(el).minWidth }];
          }),
        ),
      );
    const afterHydration = await read();
    await page.click("#inc");
    await page.waitForTimeout(100);
    const afterUpdate = await read();
    r.raw = { before, afterHydration, afterUpdate, recoverable: await page.evaluate(() => window.__errors), console: log.splice(0) };
    await page.close();
  }

  // E. The library's own parts.
  {
    const page = await context.newPage();
    const log = collect(page);
    gate = Promise.withResolvers();
    await page.goto("http://probe.test/library", { waitUntil: "commit" });
    await page.waitForSelector('input[type="number"]', { state: "attached" });
    const styles = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("[style]")].map((el) => `${el.tagName.toLowerCase()}.${el.className || el.getAttribute("type") || ""}: ${JSON.stringify(el.getAttribute("style"))}`),
      );
    const before = await styles();
    gate.resolve();
    await page.waitForFunction(() => window.__hydrated === true);
    await page.waitForTimeout(300);
    r.library = {
      before,
      afterHydration: await styles(),
      hiddenNumberInputVisible: await page.evaluate(() => {
        const el = document.querySelector('input[type="number"]');
        const s = getComputedStyle(el);
        return { opacity: s.opacity, position: s.position, width: s.width };
      }),
      console: log.splice(0),
    };
    await page.close();
  }
  await browser.close();
}
console.log(JSON.stringify(report, null, 2));

function count(html) {
  return (html.match(/ style="/g) ?? []).length;
}
function collect(page) {
  const log = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") log.push(`${m.type()}: ${m.text().slice(0, 2500)}`);
  });
  page.on("pageerror", (e) => log.push(`pageerror: ${String(e).slice(0, 300)}`));
  return log;
}
