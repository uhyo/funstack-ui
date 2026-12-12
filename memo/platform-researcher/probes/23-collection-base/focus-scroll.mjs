// #319, 2026-12-12. Run: CHROME=<Chrome for Testing 159> node focus-scroll.mjs
// Roving focus inside a scrollable listbox that sits in a scrolled page:
// 1. does item.focus() / focus({preventScroll}) + scrollIntoView({block:"nearest", container:"nearest"})
//    scroll the page as well as the list? 2. :focus-visible after a pointer click followed by a
//    script focus() from keydown, and with focus({focusVisible}). 3. scrollIntoView returns a promise?
import { createRequire } from "node:module";
const require = createRequire("/home/uhyo/repos/funstack-ui/packages/ui/package.json");
const pw = require("playwright");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const html = `<!doctype html><style>body{margin:0;height:3000px} #lb{position:absolute;top:900px;left:10px;height:160px;width:200px;overflow:auto;border:1px solid}
[role=option]{height:30px} [role=option]:focus-visible{outline:3px solid red}</style>
<div id=lb role=listbox aria-label=L>${Array.from({ length: 40 }, (_, i) => `<div role=option id=o${i} tabindex=${i ? -1 : 0}>Item ${i}</div>`).join("")}</div>
<script>lb.addEventListener('keydown',e=>{const a=document.activeElement;const n=e.key==='ArrowDown'?a.nextElementSibling:e.key==='ArrowUp'?a.previousElementSibling:null;if(n){e.preventDefault();n.focus();}})</script>`;
const engines = [["chromium", pw.chromium, {}], ["firefox", pw.firefox, {}]];
if (process.env.CHROME) engines.push(["chrome-159", pw.chromium, { executablePath: process.env.CHROME }]);
for (const [name, type, launch] of engines) {
  const b = await type.launch(launch);
  const p = await b.newPage({ viewport: { width: 800, height: 600 } });
  await p.setContent(html);
  console.log(`\n### ${name} ${b.version()}`);
  const reset = () => p.evaluate(() => { window.scrollTo(0, 400); lb.scrollTop = 0; }); // list top at y=500 in a 600px viewport, bottom at 660 (partly below the fold)
  const state = () => p.evaluate(() => `page=${Math.round(scrollY)} list=${Math.round(lb.scrollTop)}`);
  for (const [label, fn] of [
    ["o30.focus()", () => o30.focus()],
    ["o30.focus({preventScroll:true})", () => o30.focus({ preventScroll: true })],
    ["o30.scrollIntoView({block:'nearest'})", () => o30.scrollIntoView({ block: "nearest" })],
    ["o30.scrollIntoView({block:'nearest',container:'nearest'})", () => o30.scrollIntoView({ block: "nearest", container: "nearest" })],
    ["focus({preventScroll}) + scrollIntoView(nearest, container)", () => { o30.focus({ preventScroll: true }); o30.scrollIntoView({ block: "nearest", container: "nearest" }); }],
  ]) {
    await reset();
    await p.evaluate(fn);
    await wait(50);
    console.log(label.padEnd(62), await state());
  }
  console.log("scrollIntoView returns:", await p.evaluate(() => { const r = o1.scrollIntoView({ block: "nearest" }); return r === undefined ? "undefined" : Object.prototype.toString.call(r); }), "| scrollIntoViewIfNeeded:", await p.evaluate(() => typeof Element.prototype.scrollIntoViewIfNeeded));
  // focus-visible
  await reset();
  const box = await (await p.$("#o2")).boundingBox();
  await p.mouse.click(box.x + 5, box.y + 5);
  const fv = () => p.evaluate(() => `${document.activeElement.id} fv=${document.activeElement.matches(":focus-visible")}`);
  const r = [`click o2: ${await fv()}`];
  await p.keyboard.press("ArrowDown"); r.push(`ArrowDown (script focus in keydown): ${await fv()}`);
  await p.mouse.click(box.x + 5, box.y + 5); r.push(`click o2: ${await fv()}`);
  await p.evaluate(() => o5.focus()); r.push(`script o5.focus() after click: ${await fv()}`);
  await p.evaluate(() => o6.focus({ focusVisible: true })); r.push(`o6.focus({focusVisible:true}): ${await fv()}`);
  await p.evaluate(() => o7.focus({ focusVisible: false })); r.push(`o7.focus({focusVisible:false}): ${await fv()}`);
  console.log(r.join("\n"));
  await b.close();
}
