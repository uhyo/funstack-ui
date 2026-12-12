// CDP accessibility checks for chromium-reports 44 and 70 (2026-12-12).
// Usage: node ax.cjs <path-to-playwright-package-dir>
const path = require("node:path");
const pw = require(process.argv[2] || "playwright");
const R = path.resolve(__dirname, "../../chromium-reports");
(async () => {
  const browser = await pw.chromium.launch();
  const page = await browser.newPage();
  console.log("UA:", await page.evaluate(() => navigator.userAgent));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Accessibility.enable");
  const dump = async (label, filter) => {
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    for (const n of nodes.filter(filter)) {
      const p = Object.fromEntries((n.properties || []).map((x) => [x.name, x.value?.value]));
      console.log(label.padEnd(34), n.role?.value, JSON.stringify(n.name?.value), JSON.stringify(p));
    }
  };
  // 44
  await page.goto("file://" + R + "/44-dialog-popover-modal/repro.html");
  await page.click("#open");
  await dump("44 popover (auto) open", (n) => n.role?.value === "dialog");
  console.log("   :modal =", await page.evaluate(() => document.getElementById("pop").matches(":modal")));
  await page.evaluate(() => { const d = document.getElementById("pop"); d.hidePopover(); d.popover = "manual"; d.showPopover(); });
  await dump("44 popover=manual open", (n) => n.role?.value === "dialog");
  await page.evaluate(() => { const d = document.getElementById("pop"); d.hidePopover(); d.removeAttribute("popover"); d.show(); });
  await dump("44 show()", (n) => n.role?.value === "dialog");
  await page.evaluate(() => { const d = document.getElementById("pop"); d.close(); d.showModal(); });
  await dump("44 showModal()", (n) => n.role?.value === "dialog");
  await page.evaluate(() => { const d = document.getElementById("pop"); d.close(); d.popover = "auto"; d.setAttribute("aria-modal", "false"); d.showPopover(); });
  await dump("44 popover + aria-modal=false", (n) => n.role?.value === "dialog");
  // 70
  await page.goto("file://" + R + "/70-number-ax-range/repro.html");
  await dump("70 spinbuttons", (n) => n.role?.value === "spinbutton");
  await browser.close();
})();
