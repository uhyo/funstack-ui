import { chromium } from "playwright";
const b = await chromium.launch(); const page = await b.newPage();
const state = () => page.evaluate(() => ({ open: [...document.querySelectorAll("[role=menu]")].filter((m) => m.matches(":popover-open")).length, focus: document.activeElement?.tagName + ":" + (document.activeElement?.dataset.testid || document.activeElement?.id || document.activeElement?.textContent?.slice(0, 20)) }));
for (const id of ["plain", "incell"]) {
  await page.goto("http://localhost:5312/repro.html?grid=multiple"); await page.waitForSelector("[data-testid=incell]");
  await page.focus(`[data-testid=${id}]`); await page.keyboard.press("Enter"); await page.waitForTimeout(150);
  const a = await state(); await page.keyboard.press("Escape"); await page.waitForTimeout(250);
  console.log(id, "single level | open:", JSON.stringify(a), "| after Escape:", JSON.stringify(await state()));
  // ArrowLeft closes only the submenu?
  await page.focus(`[data-testid=${id}]`); await page.keyboard.press("Enter"); await page.waitForTimeout(150); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250); await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(250);
  console.log(id, "ArrowLeft in submenu:", JSON.stringify(await state()));
}
await b.close();
