// Which Playwright 1.65 calls compute the accessible name in the utility world?
import { firefox, expect } from "@playwright/test";
const call = process.argv[2];
const browser = await firefox.launch();
const page = await browser.newPage();
let crashed = false;
page.on("crash", () => {
  crashed = true;
});
await page.setContent(
  `<span id="ref">Help</span><button aria-labelledby="ref">?</button><div id="other" aria-labelledby="ref">x</div>`,
);
const btn = page.locator("button");
const calls = {
  toBeVisible: () => expect(btn).toBeVisible(),
  toBeVisibleOther: () => expect(page.locator("#other")).toBeVisible(),
  waitFor: () => btn.waitFor(),
  click: () => btn.click(),
  hover: () => btn.hover(),
  focus: () => btn.focus(),
  getByRoleNoName: () => page.getByRole("button").count(),
  getByRoleName: () => page.getByRole("button", { name: "Help" }).count(),
  toHaveAccessibleName: () => expect(btn).toHaveAccessibleName("Help"),
  toBeVisibleLate: async () => {
    await page.evaluate(() => { const b = document.querySelector("button"); b.hidden = true; setTimeout(() => (b.hidden = false), 500); });
    await expect(btn).toBeVisible();
  },
  toBeVisibleLateUnlabelled: async () => {
    await page.evaluate(() => { const d = document.createElement("p"); d.id = "late"; d.textContent = "late"; d.hidden = true; document.body.append(d); setTimeout(() => (d.hidden = false), 500); });
    await expect(page.locator("#late")).toBeVisible();
  },
  ariaSnapshot: () => page.locator("body").ariaSnapshot(),
};
try {
  await calls[call]();
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("*")) void el.ariaLabelledByElements;
  });
  await page.evaluate(() => 1);
  console.log(call, "ok");
} catch (e) {
  console.log(call, crashed ? "CRASH" : "error " + e.message.split("\n")[0]);
}
await browser.close();
