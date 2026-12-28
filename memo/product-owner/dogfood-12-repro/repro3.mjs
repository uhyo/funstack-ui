import { chromium, firefox } from "playwright";
const b = await (process.env.BROWSER === "firefox" ? firefox : chromium).launch(); const page = await b.newPage();
const state = () => page.evaluate(() => ({ open: [...document.querySelectorAll("[role=menu]")].filter((m) => m.matches(":popover-open")).length, focus: document.activeElement?.tagName + ":" + (document.activeElement?.dataset.testid || document.activeElement?.textContent?.slice(0, 12)) }));
await page.goto("http://localhost:5312/repro.html?grid=multiple"); await page.waitForSelector("[data-testid=incell]");
// The keyboard path: Tab into the grid, to the menu cell, Enter presses its only button.
await page.focus("table"); await page.keyboard.press("ArrowRight"); await page.keyboard.press("Enter"); await page.waitForTimeout(200);
console.log("cell Enter:", JSON.stringify(await state()));
await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250);
console.log("submenu open:", JSON.stringify(await state()));
await page.keyboard.press("Escape"); await page.waitForTimeout(250);
console.log("after Escape 1:", JSON.stringify(await state()));
await page.keyboard.press("Escape"); await page.waitForTimeout(250);
console.log("after Escape 2:", JSON.stringify(await state()));
await b.close();
