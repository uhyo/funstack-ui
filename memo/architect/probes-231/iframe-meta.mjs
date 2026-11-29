// Issue #231: can a vitest browser row get a strict CSP without a response header? An iframe whose
// document is written with a <meta http-equiv> policy, read from the parent.
//   REPO=/path/to/checkout-with-node_modules node memo/architect/probes-231/iframe-meta.mjs
import { createRequire } from "node:module";
import path from "node:path";
const repo = process.env.REPO;
const require = createRequire(path.join(repo, "packages/ui/package.json"));
const { chromium, firefox } = require("playwright");
for (const [name, type] of [["chromium", chromium], ["firefox", firefox]]) {
  const browser = await type.launch();
  const page = await browser.newPage();
  await page.route("http://probe.test/", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }));
  await page.goto("http://probe.test/");
  const result = await page.evaluate(async () => {
    const iframe = document.createElement("iframe");
    document.body.append(iframe);
    const doc = iframe.contentDocument;
    doc.open();
    const violations = [];
    doc.addEventListener("securitypolicyviolation", (e) => violations.push(e.effectiveDirective));
    doc.write(
      `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="style-src 'nonce-abc'">` +
        `<style nonce="abc">[data-x]{color:rgb(0, 0, 255)}</style></head>` +
        `<body><div id="a" style="color: rgb(255, 0, 0)">a</div><div id="x" data-x>x</div></body></html>`,
    );
    doc.close();
    await new Promise((r) => setTimeout(r, 100));
    const a = doc.getElementById("a");
    const before = { attr: a.getAttribute("style"), color: iframe.contentWindow.getComputedStyle(a).color };
    a.style.setProperty("color", "rgb(0, 128, 0)");
    const style = doc.createElement("style");
    style.nonce = "abc";
    style.textContent = "#x{min-width:7px}";
    doc.head.append(style);
    const blocked = doc.createElement("style");
    blocked.textContent = "#x{min-height:7px}";
    doc.head.append(blocked);
    await new Promise((r) => setTimeout(r, 100));
    const x = iframe.contentWindow.getComputedStyle(doc.getElementById("x"));
    return {
      before,
      afterCssom: iframe.contentWindow.getComputedStyle(a).color,
      noncedSheetAtParse: x.color,
      noncedScriptInserted: x.minWidth,
      unnoncedScriptInserted: x.minHeight,
      violations,
    };
  });
  console.log(name, browser.version(), JSON.stringify(result));
  await browser.close();
}
