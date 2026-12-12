// What does the user SEE after typing "1,5" into <input type=number> (en-US UI)? (2026-12-12)
// Usage: node number-comma.cjs <playwright-package-dir> [chromium|firefox]
const pw = require(process.argv[2]);
const name = process.argv[3] || "chromium";
(async () => {
  const browser = await pw[name].launch(name === "chromium" ? { args: ["--lang=en-US"] } : {});
  const page = await browser.newPage({ locale: "en-US" });
  await page.setContent(`<input id="n" type="number" step="any" aria-label="n">`);
  const shown = () => page.evaluate(() => new Promise((res) => {
    const n = document.getElementById("n"); n.focus(); document.execCommand("selectAll");
    document.addEventListener("copy", () => res(String(getSelection())), { once: true });
    document.execCommand("copy"); setTimeout(() => res("(no copy event)"), 300);
  }));
  const state = () => page.$eval("#n", (e) => ({ value: e.value, badInput: e.validity.badInput, valid: e.validity.valid }));
  console.log(name, browser.version(), "navigator.language=" + (await page.evaluate(() => navigator.language)));
  for (const [how, fn] of [
    ["typed key by key", async (s) => page.keyboard.type(s)],
    ["insertText (paste-like)", async (s) => page.keyboard.insertText(s)],
  ]) {
    for (const s of ["1,5", "1,234", "1.5"]) {
      await page.fill("#n", ""); await page.focus("#n"); await fn(s);
      console.log(`  ${how.padEnd(24)} ${JSON.stringify(s).padEnd(8)} shown=${JSON.stringify(await shown()).padEnd(10)} ${JSON.stringify(await state())}`);
    }
  }
  await browser.close();
})();
