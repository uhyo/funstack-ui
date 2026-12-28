// #329 (d): overlaps in both orders. Slow mode (3 s per request).
import { start, sleep } from "./run.mjs";
const F = ["drawer", "menus", "first", "nameField", "pager", "status", "arrowName", "gridPend", "count", "sel", "crash", "toasts", "viewSel", "folderSel"];
const startSave = async (page, row = 1) => { await page.click(`tbody tr:nth-child(${row}) th input`); await page.keyboard.press("End"); await page.keyboard.type("x"); await page.keyboard.press("Enter"); await sleep(250); };
const cases = {
  "idle sort, then row menu > Edit details while it loads": async (s, page) => { await page.click("thead th:nth-child(4) button"); await sleep(300); await page.click("tbody tr:nth-child(3) .icon-button"); await page.click(".menu:popover-open .menu-item:has-text('Edit details')"); },
  "idle sort, then tick rows 2,3 while it loads": async (s, page) => { await page.click("thead th:nth-child(4) button"); await sleep(300); await page.click("tbody tr:nth-child(2) input[type=checkbox]"); await page.click("tbody tr:nth-child(3) input[type=checkbox]"); },
  "idle sort x3 (size, name, type) 400ms apart": async (s, page) => { await page.click("thead th:nth-child(4) button"); await sleep(400); await page.click("thead th:nth-child(2) button"); await sleep(400); await page.click("thead th:nth-child(3) button"); },
  "idle sort, save starts 300ms later": async (s, page) => { await page.click("thead th:nth-child(4) button"); await sleep(300); await startSave(page); },
  "save pending -> sort, then Next (two loads)": async (s, page) => { await startSave(page); await page.click("thead th:nth-child(4) button"); await sleep(400); await page.click(".pager button:has-text('Next')"); },
  "idle Next, save starts, Next again": async (s, page) => { await page.click(".pager button:has-text('Next')"); await sleep(300); await startSave(page); await page.click(".pager button:has-text('Next')"); },
  "idle view pick, then sort while it loads (no save)": async (s, page) => { await page.click(".view:has-text('Largest')"); await sleep(400); await page.click("thead th:nth-child(2) button"); },
  "save pending -> tick row 2, sort, tick row 3": async (s, page) => { await startSave(page); await page.click("tbody tr:nth-child(2) input[type=checkbox]"); await page.click("thead th:nth-child(4) button"); await sleep(200); await page.click("tbody tr:nth-child(3) input[type=checkbox]", { timeout: 1500 }); },
};
for (const [name, act] of Object.entries(cases)) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) continue;
  const s = await start({ query: "?slow=1" });
  await s.run(name, () => act(s, s.page), 11500, F);
  s.dump(); await s.close();
}
