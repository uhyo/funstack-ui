// Issue #231, second probe: `use(browser())` (react-dom 19.3) and per-instance values in a
// nonce'd hoisted <style>, under `style-src 'nonce-abc'`.
//   REPO=/path/to/checkout-with-node_modules node memo/architect/probes-231/run2.mjs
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
const esbuild = require(path.join(pnpm, fs.readdirSync(pnpm).find((d) => d.startsWith("esbuild@")), "node_modules/esbuild"));
const { chromium, firefox } = require("playwright");

const out = fs.mkdtempSync(path.join(os.tmpdir(), "probe-231b-"));
const common = { bundle: true, format: "esm", jsx: "automatic", nodePaths: [path.join(ui, "node_modules")], define: { "process.env.NODE_ENV": '"development"' }, logLevel: "error" };
await esbuild.build({ ...common, entryPoints: [path.join(here, "client2.tsx")], outfile: path.join(out, "client.js"), platform: "browser" });
await esbuild.build({ ...common, entryPoints: [path.join(here, "server2.tsx")], outfile: path.join(out, "server.mjs"), platform: "node", banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
const { renderApp2 } = await import(pathToFileURL(path.join(out, "server.mjs")).href);
const clientJs = fs.readFileSync(path.join(out, "client.js"), "utf8");
const CSP = "default-src 'none'; script-src 'nonce-abc'; style-src 'nonce-abc'";

const server = {};
for (const which of ["values", "browser", "browser-no-boundary"]) server[which] = await renderApp2(which);
server["values-streamed"] = await renderApp2("values", true);
const report = {
  server: {
    values: { styleAttributes: (server.values.html.match(/ style="/g) ?? []).length, styleElements: server.values.html.match(/<style[^>]*>[^<]*<\/style>/g), log: server.values.log },
    "values-streamed": { afterShell: server["values-streamed"].html.slice(server["values-streamed"].html.indexOf("</script>", server["values-streamed"].html.indexOf("<body")) ), log: server["values-streamed"].log },
    browser: { body: server.browser.html.slice(server.browser.html.indexOf("<body")), log: server.browser.log },
    "browser-no-boundary": { htmlLength: server["browser-no-boundary"].html.length, log: server["browser-no-boundary"].log },
  },
};

for (const [name, type] of [["chromium", chromium], ["firefox", firefox]]) {
  const browser = await type.launch();
  const r = (report[name] = { version: browser.version() });
  const context = await browser.newContext();
  let gate = Promise.withResolvers();
  await context.route("http://probe.test/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/client.js") return gate.promise.then(() => route.fulfill({ contentType: "text/javascript", body: clientJs }));
    return route.fulfill({ contentType: "text/html", headers: { "content-security-policy": CSP }, body: server[url.pathname.slice(1)].html });
  });
  const collect = (page) => {
    const log = [];
    page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && log.push(`${m.type()}: ${m.text().slice(0, 400)}`));
    page.on("pageerror", (e) => log.push(`pageerror: ${String(e).slice(0, 300)}`));
    return log;
  };

  for (const variant of ["values", "values-streamed"]) {
    const page = await context.newPage();
    const log = collect(page);
    gate = Promise.withResolvers();
    await page.goto(`http://probe.test/${variant}`, { waitUntil: "commit" });
    await page.waitForSelector("#late");
    const read = () =>
      page.evaluate(() => ({
        ...Object.fromEntries(
          ["shell", "late"].map((id) => {
            const el = document.getElementById(id);
            return [id, { minWidth: getComputedStyle(el).minWidth, style: el.getAttribute("style"), mark: el.getAttribute("data-fsui-style") }];
          }),
        ),
        headStyles: [...document.head.querySelectorAll("style[data-precedence]")].map((s) => `${s.dataset.precedence} [${s.dataset.href}] ${s.textContent}`),
      }));
    const before = await read();
    gate.resolve();
    await page.waitForFunction(() => window.__hydrated === true);
    await page.waitForTimeout(300);
    const afterHydration = await read();
    await page.click("#shell"); // the value goes away: 30% -> null
    await page.waitForTimeout(100);
    const afterValueRemoved = await read();
    r[variant] = { before, afterHydration, afterValueRemoved, recoverable: await page.evaluate(() => window.__errors), console: log };
    await page.close();
  }
  {
    const page = await context.newPage();
    const log = collect(page);
    gate = Promise.withResolvers();
    await page.goto("http://probe.test/browser", { waitUntil: "commit" });
    await page.waitForSelector("#fallback");
    const before = await page.evaluate(() => ({ bo: document.getElementById("bo") !== null, fallback: document.getElementById("fallback") !== null }));
    gate.resolve();
    await page.waitForSelector("#bo");
    await page.waitForTimeout(200);
    r.browser = {
      before,
      after: await page.evaluate(() => ({
        fallback: document.getElementById("fallback") !== null,
        boStyle: document.getElementById("bo").getAttribute("style"),
        everUnstyled: window.__boUnstyled,
        recoverable: window.__errors,
      })),
      console: log,
    };
    await page.close();
  }
  await browser.close();
}
console.log(JSON.stringify(report, null, 2));
