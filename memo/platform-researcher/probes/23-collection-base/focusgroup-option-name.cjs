// #319, 2026-12-12. Run from packages/ui: node <this file> <chrome path>
// Accessible name of items whose `option` role is inferred by focusgroup="listbox" vs explicit role="option".
const pw = require("/home/uhyo/repos/funstack-ui/packages/ui/node_modules/playwright");
(async () => {
  for (const exe of [undefined, process.argv[2]].filter((x, i) => i === 0 || x)) {
    const b = await pw.chromium.launch(exe ? { executablePath: exe } : {});
    const p = await b.newPage();
    await p.setContent(`<div focusgroup="listbox" aria-label="Inferred"><div tabindex=0>Apple</div><div tabindex=0 aria-selected="true">Banana</div></div>
<div focusgroup="listbox" role="listbox" aria-label="Explicit"><div tabindex=0 role="option">Cherry</div><div tabindex=0 role="option" aria-selected="true">Date</div></div>`);
    const c = await p.context().newCDPSession(p);
    const { nodes } = await c.send("Accessibility.getFullAXTree");
    console.log(b.version(), nodes.filter((n) => !n.ignored && ["listbox", "option"].includes(n.role.value)).map((n) => `${n.role.value}"${n.name?.value ?? ""}"${(n.properties || []).filter((x) => x.name === "selected").map((x) => " selected=" + x.value.value).join("")}`).join(" | "));
    await b.close();
  }
})();
