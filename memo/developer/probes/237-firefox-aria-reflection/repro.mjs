// Minimal, library-free repro for FUNSTACK UI #237.
// Usage: node repro.mjs <variant>
//   variant "role"     : Playwright getByRole (utility world reads ariaLabelledByElements), then page world reads it
//   variant "pageonly" : page world reads it, no utility-world access
//   variant "pagefirst": page world reads it first, then getByRole, then page world again
//   variant "nolb"     : getByRole on a button without aria-labelledby, then page world reads ariaLabelledByElements
//   variant "desc"     : same as "role" but reads ariaDescribedByElements (Playwright reads it for description)
import { firefox, chromium } from "@playwright/test";
const variant = process.argv[2] ?? "role";
const engine = process.argv[3] === "chromium" ? chromium : firefox;
const browser = await engine.launch(process.env.FF_EXE ? { executablePath: process.env.FF_EXE } : {});
const page = await browser.newPage();
let crashed = false;
page.on("crash", () => {
  crashed = true;
});
await page.setContent(
  `<span id="label">Help</span><span id="desc">More</span>` +
    (variant === "nolb"
      ? `<button>Help</button>`
      : `<button aria-labelledby="label" aria-describedby="desc">?</button>`),
);
try {
  if (variant === "pagefirst")
    await page.evaluate(() => document.querySelector("button").ariaLabelledByElements?.length);
  if (variant !== "pageonly") {
    // Any Playwright call that computes the accessible name works: getByRole with name, toHaveAccessibleName, ariaSnapshot.
    console.log("count:", await page.getByRole("button", { name: "Help" }).count());
    if (variant === "desc") console.log("desc:", await page.getByRole("button").evaluate(() => 0));
  }
  const prop = variant === "desc" ? "ariaDescribedByElements" : "ariaLabelledByElements";
  const n = await page.evaluate(
    (prop) => String(document.querySelector("button")[prop]?.length),
    prop,
  );
  console.log(variant, "page world read:", n);
} catch (e) {
  console.log(
    variant,
    crashed ? "CRASH (page 'crash' event fired)" : "error",
    "-",
    e.message.split("\n")[0],
  );
}
console.log("browser:", browser.version());
await browser.close();
