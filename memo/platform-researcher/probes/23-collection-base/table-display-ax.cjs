// #319, 2026-12-12. Run: node table-display-ax.cjs [chrome path]
// Does a <table> keep table / grid semantics in Chromium when its parts are laid out with
// display:grid / display:contents / subgrid / display:block (a virtualized table needs non-table layout)?
const pw = require("/home/uhyo/repos/funstack-ui/packages/ui/node_modules/playwright");
const t = (css, role = "") => `<style>${css}</style><table ${role} aria-label=T><thead><tr><th>Name</th><th>Age</th></tr></thead><tbody><tr><td>Ann</td><td>3</td></tr></tbody></table>`;
const cases = {
  "default": t(""),
  "table grid, tr subgrid": t("table{display:grid;grid-template-columns:1fr 1fr} thead,tbody{display:contents} tr{display:grid;grid-column:1/-1;grid-template-columns:subgrid}"),
  "table grid, tr contents": t("table{display:grid;grid-template-columns:1fr 1fr} thead,tbody,tr{display:contents}"),
  "all block": t("table,thead,tbody,tr,th,td{display:block}"),
  "all block + role=grid": t("table,thead,tbody,tr,th,td{display:block}", "role=grid"),
};
(async () => {
  for (const exe of [undefined, process.argv[2]].filter((x, i) => i === 0 || x)) {
    const b = await pw.chromium.launch(exe ? { executablePath: exe } : {});
    const p = await b.newPage();
    const c = await p.context().newCDPSession(p);
    console.log("###", b.version());
    for (const [k, html] of Object.entries(cases)) {
      await p.setContent(html);
      const { nodes } = await c.send("Accessibility.getFullAXTree");
      console.log(`[${k}]`, nodes.filter((n) => !n.ignored && !["RootWebArea", "StaticText", "InlineTextBox"].includes(n.role.value)).map((n) => n.role.value + (n.name?.value ? `"${n.name.value}"` : "")).join(" | "));
    }
    await b.close();
  }
})();
