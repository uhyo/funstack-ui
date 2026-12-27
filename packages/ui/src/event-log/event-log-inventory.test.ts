// The event log covers every state a component owns (#293, conventions 16.5): this guard lists
// the states from the public props in the source (`default<State>`, `<state>ChangeAction`,
// `<state>CommitAction`) and fails for one that is neither a row of the behaviour table
// (`__tests__/event-log-rows.tsx`), an overlay's `open`, nor an exclusion with its reason here.
// The other half is a type: the `log` option of `useControllableAction` is a required key.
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
  "Menu open",
  "Combobox open",
  "MultiSelect open",
  "HoverCard open",
  "NavigationMenu open",
];

/** States with no entry, or no request entry (16.5 "What has no entry", 16.8). */
const NOT_LOGGED = {
  "OTPField value": "each call is a keystroke; it could be a one-time code",
  "Combobox inputValue": "each call is a keystroke",
  "Grid sort": "a row of 16.5 not wired yet: its `details` have no `reason` (#293)",
  "Accordion open": "Accordion.Item's `defaultOpen`, JS-free only: facts of the Root's `value`",
};

/** `"number-field"` to `"NumberField"`, the name the consumer imports. */
const componentOf = (folder: string) =>
  folder === "otp-field"
    ? "OTPField"
    : folder.replace(/(?:^|-)([a-z])/g, (_, letter: string) => letter.toUpperCase());

function publicStates(): Set<string> {
  const states = new Set<string>();
  for (const folder of readdirSync(src, { withFileTypes: true })) {
    if (!folder.isDirectory() || ["__tests__", "internal", "bin", "types"].includes(folder.name)) {
      continue;
    }
    for (const file of readdirSync(join(src, folder.name))) {
      if (!/\.tsx?$/.test(file) || /\.test\./.test(file)) continue;
      const text = readFileSync(join(src, folder.name, file), "utf8");
      const props = /^\s+(?:default([A-Z]\w*)|(\w+?)(?:Change|Commit)Action)\?:/gm;
      for (const [, uncontrolled, action] of text.matchAll(props)) {
        const name = uncontrolled ?? action!;
        states.add(`${componentOf(folder.name)} ${name[0]!.toLowerCase()}${name.slice(1)}`);
      }
    }
  }
  return states;
}

describe("the event log's inventory (16.5)", () => {
  it("every public state has a decided log row", () => {
    const covered = stateRows.map((row) => `${row.component} ${row.state}`);
    const decided = new Set([...covered, ...OVERLAYS, ...Object.keys(NOT_LOGGED)]);
    expect([...publicStates()].sort()).toEqual([...decided].sort());
  });

  it("the table is conventions 16.5's 22 states, less Grid's sort", () => {
    expect(new Set(stateRows.map((row) => `${row.component} ${row.state}`)).size).toBe(21);
  });
});
