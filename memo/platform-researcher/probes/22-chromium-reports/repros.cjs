// Drives the chromium-reports repro.html files (34, 58, 44 log) and prints their on-page results. (2026-12-12)
// Usage: node repros.cjs <playwright-package-dir> <chromium|firefox>
const path = require("node:path");
const pw = require(process.argv[2]);
const name = process.argv[3];
const R = "file://" + path.resolve(__dirname, "../../chromium-reports");
(async () => {
  const browser = await pw[name].launch();
  const page = await browser.newPage();
  console.log(`## ${name} ${browser.version()}`);
  await page.goto(R + "/34-checked-indeterminate/repro.html");
  console.log("34:", (await page.innerText("#result")).replace(/\n/g, " | "));
  await page.goto(R + "/58-vertical-range-arrows/repro.html");
  for (const id of ["a", "b"]) {
    for (const k of ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"]) {
      await page.$eval("#" + id, (e) => { e.value = 50; e.focus(); });
      await page.keyboard.press(k);
      await page.waitForTimeout(80);
    }
  }
  console.log("58 result:", await page.innerText("#result"));
  console.log((await page.innerText("#log")).split("\n").slice(1).map((l) => "   " + l).join("\n"));
  await page.goto(R + "/44-dialog-popover-modal/repro.html");
  await page.click("#open"); await page.waitForTimeout(150);
  console.log("44 log:", (await page.innerText("#log")).split("\n").slice(1).join(" | "));
  await browser.close();
})();
