import { chromium, firefox } from "playwright";
const b = await (process.env.BROWSER === "firefox" ? firefox : chromium).launch();
const page = await b.newPage();
const logs = []; page.on("console", (m) => logs.push(m.type() + ": " + m.text().slice(0, 300)));
const state = () => page.evaluate(() => ({ open: [...document.querySelectorAll("[role=menu]")].filter((m) => m.matches(":popover-open")).length, focus: document.activeElement?.tagName + ":" + (document.activeElement?.dataset.testid || document.activeElement?.id || document.activeElement?.textContent?.slice(0, 20)) }));
for (const grid of ["multiple", "cells", "static"]) for (const id of ["plain", "incell"]) {
  await page.goto("http://localhost:5312/repro.html?grid=" + grid); await page.waitForSelector("[data-testid=incell]");
  await page.focus(`[data-testid=${id}]`); await page.keyboard.press("Enter"); await page.waitForTimeout(150);
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250);
  const a = await state(); await page.keyboard.press("Escape"); await page.waitForTimeout(250);
  const c = await state(); await page.keyboard.press("Escape"); await page.waitForTimeout(250);
  const d = await state();
  console.log(grid, id, "| submenu open:", JSON.stringify(a), "| after Escape 1:", JSON.stringify(c), "| after Escape 2:", JSON.stringify(d));
}
// A TextField in a cell: Escape while editing
await page.goto("http://localhost:5312/repro.html?grid=multiple"); await page.click("#field"); await page.keyboard.type("zz"); await page.keyboard.press("Escape"); await page.waitForTimeout(150);
console.log("textfield after Escape:", await page.inputValue("#field"), JSON.stringify(await state()));
console.log(logs.filter((l) => !l.includes("vite") && !l.includes("DevTools")).join("\n"));
await b.close();
