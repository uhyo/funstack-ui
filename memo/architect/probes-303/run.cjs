const pw = require("playwright");
const path = require("path");
(async () => {
  for (const name of ["chromium", "firefox", "webkit"]) {
    let browser;
    try { browser = await pw[name].launch(); } catch (e) { console.log(name, "unavailable", String(e).slice(0, 100)); continue; }
    console.log(name, browser.version());
    for (const mode of ["removed-js", "removed-native", "removed-hidden-js", "removed-hidden-native", "sync-removed", "sync-hidden", "state", "state-script", "replace", "stale"]) {
      const page = await browser.newPage();
      await page.goto("file://" + path.join(__dirname, "page.html") + "?mode=" + mode);
      await page.waitForTimeout(100);
      await page.evaluate(() => { window.log.length = 0; });
      if (mode === "state-script") await page.evaluate(() => window.scriptClose());
      else await page.mouse.click(5, 300);
      await page.waitForTimeout(300);
      console.log(name, mode, "\n   " + (await page.evaluate(() => window.log)).join("\n   "));
      await page.close();
    }
    await browser.close();
  }
})();
