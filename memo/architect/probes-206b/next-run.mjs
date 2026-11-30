// Not part of the repo's build. Copy next-page.tsx as src/app/probe206b/page.tsx and
// next-client.tsx as src/app/probe206b/client.tsx of a Next.js app, run `next dev`, then
// `node next-run.mjs http://localhost:3000/probe206b`.
import { chromium, firefox } from "playwright";
const url = process.argv[2];
for (const [name, type] of [["chromium", chromium], ["firefox", firefox]]) {
  const browser = await type.launch();
  const page = await browser.newPage();
  await page.goto(url);
  await page.waitForSelector("#await");
  await page.waitForTimeout(1500);
  for (const id of ["await", "gate"]) {
    for (const quick of [1, 3]) {
      await page.evaluate(() => { window.__h = {}; window.__t = {}; });
      const t0 = Date.now();
      for (let i = 0; i < quick; i++) { await page.click("#" + id); await page.waitForTimeout(60); }
      await page.waitForTimeout(150);
      await page.click("#victim");
      await page.waitForSelector("#popup", { timeout: 15000 });
      const victim = await page.evaluate(() => Math.round(window.__t.shown - window.__t.clicked));
      await page.waitForFunction((id) => !document.getElementById(id).hasAttribute("data-pending"), id, { timeout: 20000 });
      const settled = Date.now() - t0;
      await page.waitForTimeout(800);
      const h = await page.evaluate((id) => window.__h[id], id);
      console.log(`${name} ${id} clicks=${quick}: victim shown after ${victim} ms; pending for ${settled} ms; history ${h.join(" > ")}`);
      await page.click("#victim");
      await page.waitForTimeout(300);
    }
  }
  await browser.close();
}
