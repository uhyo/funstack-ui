const pw = require("playwright");
const path = require("path");
(async () => {
  for (const name of ["chromium", "firefox"]) {
    let browser;
    try { browser = await pw[name].launch(); } catch (e) { console.log(name, "unavailable", String(e).slice(0, 100)); continue; }
    for (const mode of ["lightdismiss", "nestedhide", "dialoginpopover"]) {
      for (const where of ["outside", "trigger"]) {
        if (where === "trigger" && mode !== "lightdismiss") continue;
        const page = await browser.newPage();
        await page.goto("file://" + path.join(__dirname, "page.html") + "?mode=" + mode);
        await page.evaluate(() => { window.log.length = 0; });
        if (where === "outside") await page.mouse.click(5, 300); else await page.mouse.click(30, (await page.viewportSize()).height - 45);
        await page.waitForTimeout(200);
        console.log(name, mode, where, "\n   " + (await page.evaluate(() => window.log)).join("\n   "));
        await page.close();
      }
    }
    await browser.close();
  }
})();
