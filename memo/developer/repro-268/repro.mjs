// jsdom: CSS.supports("selector(:user-invalid)") is true, but :user-invalid never matches.
// Run: npm install && node repro.mjs
// Compares jsdom 31.0.1 (`jsdom`) with jsdom 30.1.3 (`jsdom30`, an npm alias).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const versions = [
  ["jsdom", require("jsdom/package.json").version],
  ["jsdom30", require("jsdom30/package.json").version],
];

const summary = [];

function probe(fn) {
  try {
    return String(fn());
  } catch (error) {
    return `throws ${error.name}`;
  }
}

function run(pkg, version) {
  const { JSDOM } = require(pkg);
  const html = `<!doctype html>
    <style>input:user-invalid { color: rgb(255, 0, 0); }</style>
    <form id="form">
      <input id="input" name="q" required>
      <button id="submit">Submit</button>
    </form>`;
  const { window } = new JSDOM(html, { pretendToBeVisual: true });
  const { document, CSS } = window;
  const form = document.getElementById("form");
  const input = document.getElementById("input");
  const button = document.getElementById("submit");
  // No navigation: jsdom would log "Not implemented: HTMLFormElement.prototype.requestSubmit".
  form.addEventListener("submit", (event) => event.preventDefault());

  console.log(`\n=== jsdom ${version} ===`);

  // 1. Feature detection.
  console.log("\nCSS.supports:");
  const supports = [
    "selector(:user-invalid)",
    "selector(:user-valid)",
    "selector(:invalid)",
    "selector(:popover-open)",
    "selector(:no-such-pseudo)",
  ];
  console.table(
    supports.map((query) => ({ query, result: probe(() => CSS.supports(query)) })),
  );

  // 2. How the selector APIs treat the name (before any interaction: false is correct here).
  console.log("Selector APIs on a fresh required, empty input (all false/null is correct here):");
  console.table([
    { call: 'input.matches(":user-invalid")', result: probe(() => input.matches(":user-invalid")) },
    { call: 'input.closest(":user-invalid")', result: probe(() => input.closest(":user-invalid")) },
    {
      call: 'document.querySelector(":user-invalid")',
      result: probe(() => document.querySelector(":user-invalid")),
    },
    {
      call: 'querySelectorAll(":user-invalid").length',
      result: probe(() => document.querySelectorAll(":user-invalid").length),
    },
    { call: 'input.matches(":no-such-pseudo")', result: probe(() => input.matches(":no-such-pseudo")) },
  ]);

  // 3. States that set the HTML "user validity" flag.
  const rows = [];
  let failures = 0;
  let required = 0;
  function check(step, expected, note = "") {
    const userInvalid = input.matches(":user-invalid");
    const userValid = input.matches(":user-valid");
    const ok = userInvalid === expected.userInvalid && userValid === expected.userValid;
    if (!note.startsWith("(informational)")) {
      required++;
      if (!ok) failures++;
    }
    rows.push({
      step,
      ":invalid": input.matches(":invalid"),
      ":user-invalid": userInvalid,
      ":user-valid": userValid,
      expected: `${expected.userInvalid} / ${expected.userValid}`,
      result: ok ? "PASS" : note.startsWith("(informational)") ? "n/a" : "FAIL",
    });
    // The other selector APIs and the cascade must agree with matches().
    const others = [
      document.querySelector(":user-invalid") === input,
      input.closest(":user-invalid") === input,
      window.getComputedStyle(input).color === "rgb(255, 0, 0)",
    ];
    if (others.some((value) => value !== userInvalid)) {
      throw new Error(`querySelector/closest/computed style disagree with matches() at "${step}"`);
    }
  }

  check("initial (empty, required)", { userInvalid: false, userValid: false });

  // Simulated typing then blur, the way @testing-library/user-event does it: focus, set the
  // value and fire input/change, clear it again, blur. These are untrusted script events, so the
  // HTML spec does not require them to set user validity (browsers ignore them too).
  input.focus();
  input.value = "x";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  input.value = "";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  input.dispatchEvent(new window.Event("change", { bubbles: true }));
  input.blur();
  check("type, clear, blur (synthetic events) [1]", { userInvalid: true, userValid: false }, "(informational)");

  // form.requestSubmit(): the form submission algorithm sets user validity to true for every
  // submittable element before interactive validation. Deterministic, no user input involved.
  let invalidEvents = 0;
  input.addEventListener("invalid", () => invalidEvents++);
  form.requestSubmit();
  check(`form.requestSubmit() (invalid events: ${invalidEvents})`, {
    userInvalid: true,
    userValid: false,
  });

  // Same algorithm, entered through a submit button activation.
  form.reset();
  check("form.reset()", { userInvalid: false, userValid: false });
  button.click();
  check("submit button .click()", { userInvalid: true, userValid: false });

  // The flag stays true, so fixing the value must flip the input to :user-valid.
  input.value = "ok";
  check('then value = "ok"', { userInvalid: false, userValid: true });

  console.log("User validity scenarios (required <input> in a <form>), expected = :user-invalid / :user-valid:");
  console.table(rows);
  console.log(
    "[1] untrusted script events: the spec does not require them to set user validity (n/a).\n" +
      "querySelector(), closest() and a `input:user-invalid { color }` rule agree with matches() in every row.",
  );
  summary.push({
    jsdom: version,
    'CSS.supports("selector(:user-invalid)")': CSS.supports("selector(:user-invalid)"),
    "required rows failing": `${failures} of ${required}`,
    "consistent?":
      CSS.supports("selector(:user-invalid)") && failures > 0
        ? "NO: claims support, never matches"
        : "yes",
  });
  window.close();
}

for (const [pkg, version] of versions) run(pkg, version);

console.log(`\nSummary (Node ${process.version}):`);
console.table(summary);
process.exitCode = summary.some((row) => row["consistent?"] !== "yes") ? 1 : 0;
