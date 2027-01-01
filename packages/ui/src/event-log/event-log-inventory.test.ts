// The event log covers every state a component owns (#293, conventions 16.5): this guard lists
// the states from the public props in the source (`default<State>`, `<state>ChangeAction`,
// `<state>CommitAction`) and fails for one that is neither a row of the behaviour table
// (`__tests__/event-log-rows.tsx`), an overlay's `open`, nor an exclusion with its reason here.
// The other half is a type, the required `log` key of `useControllableAction`, and the list below of
// the calls that pass `undefined` to it.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { stateRows } from "../__tests__/event-log-rows.js";

const src = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The overlays' `open` (16.5): `__tests__/overlay-event-log-suite.tsx`, hover-card.test.tsx. */
const OVERLAYS = [
  // AlertDialog's and Drawer's Roots take DialogRoot's props.
  "Dialog open",
  "Popover open",
  "DatePicker open",
  "Menu open",
  "Combobox open",
  "MultiSelect open",
  "HoverCard open",
  "NavigationMenu open",
];

/** States with no entry, or no request entry (16.5 "What has no entry", 16.8). */
const NOT_LOGGED = {
  "OTPField value": "each call is a keystroke; it could be a one-time code",
  "Calendar month": "urgent, reported by the `onMonthChange` handler: no request",
  "Combobox inputValue": "each call is a keystroke",
  "Accordion open": "Accordion.Item's `defaultOpen`, JS-free only: facts of the Root's `value`",
  "Dialog initialFocus": "no state: the internal `defaultInitialFocus` of AlertDialog's Popup",
};

/** `"number-field"` to `"NumberField"`, the name the consumer imports. */
const componentOf = (folder: string) =>
  folder === "otp-field"
    ? "OTPField"
    : folder.replace(/(?:^|-)([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** Source without comments, so that prose naming a prop is no declaration. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, "");

/**
 * The states that a piece of source names in a property: `defaultFoo?:`, `fooChangeAction:`,
 * `readonly fooCommitAction?:`, a method signature, several on one line. An object literal's
 * action counts too: it names a state that is declared anyway. A `default*` must be optional, which
 * a default is, because objects of the library use the word for other things (`defaultElement:`).
 */
function statesIn(text: string): string[] {
  const props =
    /(?<![\w$.])(?:default([A-Z]\w*)["']?\s*\?|(\w+?)(?:Change|Commit)Action["']?\s*\??)\s*[:(]/g;
  return [...code(text).matchAll(props)].map(([, uncontrolled, action]) => {
    const name = uncontrolled ?? action!;
    return `${name[0]!.toLowerCase()}${name.slice(1)}`;
  });
}

/** A call that passes no `log`, in either spelling of `undefined`. */
const NO_LOG = /(?<![\w$.])log\s*:\s*(?:undefined|void\b)/g;

/** Every source file of the package that is no test, as a path below `src`. */
const sources = readdirSync(src, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|__tests__\//.test(file));
const read = (file: string) => readFileSync(join(src, file), "utf8");

function publicStates(): Set<string> {
  const states = new Set<string>();
  for (const file of sources) {
    const [folder, rest] = file.split("/");
    if (rest === undefined || ["internal", "bin", "types"].includes(folder!)) continue;
    for (const state of statesIn(read(file))) states.add(`${componentOf(folder!)} ${state}`);
  }
  return states;
}

describe("the event log's inventory (16.5)", () => {
  it("every public state has a decided log row", () => {
    const covered = stateRows.map((row) => `${row.component} ${row.state}`);
    const decided = new Set([...covered, ...OVERLAYS, ...Object.keys(NOT_LOGGED)]);
    expect([...publicStates()].sort()).toEqual([...decided].sort());
  });

  it("the table is conventions 16.5's: 25 states", () => {
    expect(new Set(stateRows.map((row) => `${row.component} ${row.state}`)).size).toBe(25);
  });

  it("only the overlays' Root passes no `log`: it emits by itself", () => {
    const calls = sources.flatMap((file) => [...code(read(file)).matchAll(NO_LOG)].map(() => file));
    expect(calls).toEqual(["internal/overlay/use-overlay-root.ts"]);
  });

  it.each([
    "  defaultFoo?: string;",
    "  fooChangeAction?: Action;",
    "  fooChangeAction: Action;",
    "  readonly fooCommitAction?: Action;",
    "type P = { foo?: string; fooChangeAction?: Action };",
    "  fooChangeAction?(next: string): void;",
    '  "fooChangeAction"?: Action;',
  ])("finds the state in %j", (text) => {
    expect(statesIn(text)).toEqual(["foo"]);
  });

  it("finds no state in a comment, a call or a member access", () => {
    const text = "/* fooChangeAction?: x */ // defaultFoo: x\n props.fooChangeAction(next);";
    expect(statesIn(text)).toEqual([]);
  });
});
