// #319 collection base, 2026-12-12. Run: node select-listbox.mjs
// Can a `<select multiple>` / `<select size>` with `appearance: base-select` serve as an inline
// listbox? Rich option content, mouse/keyboard selection model, typeahead, DOM focus, :focus-visible,
// AX (Chromium CDP), form value. Chromium (base-select and native) and Firefox (native only).
import { createRequire } from "node:module";
const require = createRequire("/home/uhyo/repos/funstack-ui/packages/ui/package.json");
const pw = require("playwright");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const opts = ["Apple", "Banana", "Blueberry", "Cherry", "Date", "Elderberry", "Fig", "Grape"];
const html = (base, multiple) => `<!doctype html><style>
${base ? "select{appearance:base-select} select option{display:flex;gap:8px;align-items:center}" : ""}
select{font:16px sans-serif;width:300px}
</style><script>window.log=[]</script><form id=f onsubmit="event.preventDefault();log.push('submit')"><button id=before>before</button>
<select id=s name=fruit ${multiple ? "multiple" : "size=6"}>
${opts.map((o, i) => `<option value="${o.toLowerCase()}" ${i === 5 ? "disabled" : ""}><span class=icon>*</span><span><b>${o}</b><small> desc ${i}</small></span><button type=button class=inner>x</button></option>`).join("")}
</select></form>
<script>window.log=window.log||[];s.addEventListener('input',()=>log.push('input'));s.addEventListener('change',()=>log.push('change'));</script>`;
for (const [name, type] of [["chromium", pw.chromium], ["firefox", pw.firefox]]) {
  const b = await type.launch();
  console.log(`\n### ${name} ${b.version()}`);
  for (const [base, multiple] of [[false, true], [true, true], [true, false]]) {
    if (name === "firefox" && base) continue;
    const p = await b.newPage();
    await p.setContent(html(base, multiple));
    const label = `[base=${base} ${multiple ? "multiple" : "size=6"}]`;
    const st = () =>
      p.evaluate(() => ({
        sel: [...s.selectedOptions].map((o) => o.value).join(",") || "-",
        focus: document.activeElement.tagName + (document.activeElement.className ? "." + document.activeElement.className : "") + (document.activeElement.tagName === "OPTION" ? ":" + document.activeElement.value : ""),
        fv: (() => { const a = document.activeElement; return a.matches(":focus-visible"); })(),
        form: [...new FormData(f).getAll("fruit")].join(",") || "-",
        log: log.splice(0).join(" "),
      }));
    console.log(label, "appearance:", await p.evaluate(() => getComputedStyle(s).appearance), "innerButtonsInDOM:", await p.evaluate(() => s.querySelectorAll("button.inner").length), "optionText:", JSON.stringify(await p.evaluate(() => s.options[0].text)), "height:", await p.evaluate(() => Math.round(s.getBoundingClientRect().height)));
    // keyboard
    await p.focus("#before");
    await p.keyboard.press("Tab");
    console.log(label, "Tab in", JSON.stringify(await st()));
    for (const k of ["ArrowDown", "ArrowDown", "Space", "Shift+ArrowDown", "Control+Space", "End", "Home", "c", "Control+a", "Enter"]) {
      await p.keyboard.press(k);
      await wait(30);
      console.log(label, k.padEnd(16), JSON.stringify(await st()));
    }
    // typeahead burst
    await p.keyboard.press("Home");
    await p.keyboard.type("bl", { delay: 50 });
    await wait(30);
    console.log(label, "type 'bl'".padEnd(16), JSON.stringify(await st()));
    // mouse
    const clickOpt = async (i, mods = []) => {
      const box = await (await p.$(`option:nth-child(${i + 1})`)).boundingBox();
      for (const m of mods) await p.keyboard.down(m);
      await p.mouse.click(box.x + 30, box.y + box.height / 2);
      for (const m of mods) await p.keyboard.up(m);
      await wait(30);
    };
    await clickOpt(0);
    console.log(label, "click Apple".padEnd(16), JSON.stringify(await st()));
    await clickOpt(2);
    console.log(label, "click Blueberry".padEnd(16), JSON.stringify(await st()));
    await clickOpt(4, ["Shift"]);
    console.log(label, "shift-click Date".padEnd(16), JSON.stringify(await st()));
    await clickOpt(0, ["Control"]);
    console.log(label, "ctrl-click Apple".padEnd(16), JSON.stringify(await st()));
    // click on inner button
    const ib = await (await p.$(`option:nth-child(1) button.inner`))?.boundingBox();
    if (ib && ib.width) {
      await p.evaluate(() => { window.ibClicks = 0; document.querySelector("button.inner").addEventListener("click", () => window.ibClicks++); });
      await p.mouse.click(ib.x + ib.width / 2, ib.y + ib.height / 2);
      console.log(label, "click inner <button>: clicks", await p.evaluate(() => window.ibClicks), JSON.stringify(await st()));
    } else console.log(label, "inner <button> has no box");
    if (name === "chromium") {
      const cdp = await p.context().newCDPSession(p);
      const { nodes } = await cdp.send("Accessibility.getFullAXTree");
      const show = nodes.filter((n) => !n.ignored && ["listbox", "option", "button", "ListBoxOption", "image", "StaticText"].includes(n.role?.value)).slice(0, 8);
      for (const n of show) console.log(label, "AX", n.role.value, JSON.stringify(n.name?.value ?? ""), (n.properties || []).map((x) => `${x.name}=${JSON.stringify(x.value.value)}`).join(" "), "children:", (n.childIds || []).length);
    }
    await p.close();
  }
  await b.close();
}
