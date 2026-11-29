// Does a same-origin cross-global read (no Xray) trigger the crash? Web-content-only check.
import { firefox } from "@playwright/test";
const browser = await firefox.launch();
const page = await browser.newPage();
let crashed = false;
page.on("crash", () => {
  crashed = true;
});
await page.setContent(
  `<iframe srcdoc='<span id=ref>Help</span><button aria-labelledby=ref>?</button>'></iframe>`,
);
await page.waitForTimeout(300);
try {
  const r = await page.evaluate(() => {
    const w = document.querySelector("iframe").contentWindow;
    const btn = w.document.querySelector("button");
    const a = btn.ariaLabelledByElements.length; // parent global
    const b = w.eval('document.querySelector("button").ariaLabelledByElements.length'); // child global
    return `${a} ${b}`;
  });
  await page.evaluate(() => 1);
  console.log("iframe cross-global:", crashed ? "CRASH" : "ok", r);
} catch (e) {
  console.log("iframe cross-global:", crashed ? "CRASH" : "error " + e.message.split("\n")[0]);
}
await browser.close();
