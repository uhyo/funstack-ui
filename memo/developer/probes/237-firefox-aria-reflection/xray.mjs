// Library-free and Playwright-internals-free repro for FUNSTACK UI #237.
// A custom selector engine registered with { contentScript: true } runs in Playwright's isolated
// world (a Gecko sandbox that sees the page DOM through Xray wrappers), like a WebExtension
// content script. It reads the ARIA element reflection property; the page then reads it too.
//
// Usage: PW=<path to playwright-core index.mjs> [FF_EXE=<firefox binary>] node xray.mjs <prop> <order>
//   prop : ariaLabelledByElements (default) | ariaDescribedByElements | ariaControlsElements | ariaOwnsElements
//   order: sandbox-first (default) | page-first | sandbox-only | page-only
//          sandbox-twice | setter (page sets el.ariaLabelledByElements = [label], sandbox reads)
const pwPath = process.env.PW ?? "@playwright/test";
const { firefox, selectors } = await import(pwPath);
const prop = process.argv[2] ?? "ariaLabelledByElements";
const order = process.argv[3] ?? "sandbox-first";

await selectors.register(
  "reflect",
  `({
    query(root, prop) { const el = root.querySelector("button"); void el[prop]?.length; return el; },
    queryAll(root, prop) { return [this.query(root, prop)]; },
  })`,
  { contentScript: true },
);

const browser = await firefox.launch(
  process.env.FF_EXE ? { executablePath: process.env.FF_EXE } : {},
);
const page = await browser.newPage();
let crashed = false;
page.on("crash", () => {
  crashed = true;
});
const attr = {
  ariaLabelledByElements: "aria-labelledby",
  ariaDescribedByElements: "aria-describedby",
  ariaControlsElements: "aria-controls",
  ariaOwnsElements: "aria-owns",
}[prop];
await page.setContent(
  `<span id="ref">Help</span><button ${order === "setter" ? "" : `${attr}="ref"`}>?</button>`,
);
const sandboxRead = () => page.locator(`reflect=${prop}`).count();
const pageRead = () =>
  page.evaluate((prop) => String(document.querySelector("button")[prop]?.length), prop);
try {
  const steps = {
    "sandbox-first": [sandboxRead, pageRead],
    "page-first": [pageRead, sandboxRead],
    "sandbox-only": [sandboxRead],
    "page-only": [pageRead],
    "sandbox-twice": [sandboxRead, sandboxRead],
    setter: [
      () =>
        page.evaluate((prop) => {
          document.querySelector("button")[prop] = [document.getElementById("ref")];
        }, prop),
      sandboxRead,
    ],
  }[order];
  for (const s of steps) await s();
  // A further round trip so a crash during the last step is observed.
  await page.evaluate(() => 1);
  console.log(`${browser.version()} ${prop} ${order}: ok`);
} catch (e) {
  console.log(
    `${browser.version()} ${prop} ${order}: ${crashed ? "CRASH" : "error"} - ${e.message.split("\n")[0]}`,
  );
}
await browser.close();
