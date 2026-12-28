// #329 (3): a double click on the Drawer form's Save. Counts "Saved" toasts (one per save that ran).
import { start, sleep } from "./run.mjs";
const s = await start(); const { page } = s;
await page.click("tbody tr:nth-child(1) .icon-button");
await page.click(".menu:popover-open .menu-item:has-text('Edit details')");
await page.waitForSelector(".drawer .form", { timeout: 8000 });
await page.fill(".drawer input[name=name]", "double.png");
await page.fill(".drawer .number input", "121");
let saved = 0;
await page.exposeFunction("__saved", () => { saved++; });
await page.evaluate(() => { const seen = new WeakSet(); new MutationObserver(() => { for (const t of document.querySelectorAll(".toast")) if (!seen.has(t) && t.textContent.includes("Saved")) { seen.add(t); window.__saved(); } }).observe(document.body, { childList: true, subtree: true }); });
await page.dblclick(".drawer button:has-text('Save')");
await sleep(5000);
console.log(`DOUBLE ${s.browser}: saves=${saved} drawerOpen=${await page.evaluate(() => !!document.querySelector(".drawer")?.matches("[open]"))} fieldErrors=${await page.evaluate(() => [...document.querySelectorAll(".field-error")].map((e) => e.textContent).join("|"))}`);
s.dump(); await s.close();
