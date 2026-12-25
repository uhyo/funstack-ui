// The apply effect's decision as a table (#279; popover.md 2.5, nested-popups.md 1, 6.5, 7).
// The rows are disjoint and cover every combination of the facts, which the first row checks.
import { describe, expect, it } from "vitest";
import { decideApply } from "./apply-decision.js";
import type { ApplyDecision, ApplyFacts } from "./apply-decision.js";

const FACTS = [
  "settled",
  "awaitingClose",
  "open",
  "stillOpen",
  "shown",
  "layerShown",
  "hiddenByLayerShow",
] as const satisfies readonly (keyof ApplyFacts)[];

/** What a row fixes; a fact it does not name may be either. */
type Row = readonly [name: string, facts: Partial<ApplyFacts>, decision: ApplyDecision];

const ready = { settled: true, awaitingClose: false } as const;

const TABLE: readonly Row[] = [
  ["a request or fact that the commit does not show yet", { settled: false }, "nothing"],
  ["a hide that is not over", { settled: true, awaitingClose: true }, "nothing"],
  ["closed and shown", { ...ready, open: false, shown: true }, "hide"],
  ["closed and hidden", { ...ready, open: false, shown: false }, "nothing"],
  [
    "open and shown, its layer shown or none",
    { ...ready, open: true, shown: true, layerShown: true },
    "nothing",
  ],
  [
    "a popover part open and shown inside a hidden layer",
    { ...ready, open: true, shown: true, layerShown: false, hiddenByLayerShow: true },
    "step-out",
  ],
  [
    "a dialog open and shown inside a hidden layer",
    { ...ready, open: true, shown: true, layerShown: false, hiddenByLayerShow: false },
    "nothing",
  ],
  [
    "open and hidden, its close reported since the commit",
    { ...ready, open: true, shown: false, stillOpen: false },
    "nothing",
  ],
  [
    "open and hidden, its layer shown or none",
    { ...ready, open: true, shown: false, stillOpen: true, layerShown: true },
    "show",
  ],
  [
    "open and hidden inside a hidden layer",
    { ...ready, open: true, shown: false, stillOpen: true, layerShown: false },
    "queue",
  ],
];

/** Every combination of the facts. */
const ALL = Array.from(
  { length: 2 ** FACTS.length },
  (_, bits) =>
    Object.fromEntries(FACTS.map((fact, i) => [fact, (bits & (1 << i)) !== 0])) as Record<
      keyof ApplyFacts,
      boolean
    >,
);

const matching = (row: Row): ApplyFacts[] =>
  ALL.filter((facts) =>
    FACTS.every((fact) => row[1][fact] === undefined || row[1][fact] === facts[fact]),
  );

describe("decideApply (#279)", () => {
  it("the table has exactly one row for every combination of the facts", () => {
    const covered = TABLE.flatMap(matching);
    expect(covered).toHaveLength(ALL.length);
    expect(new Set(covered).size).toBe(ALL.length);
  });

  for (const row of TABLE) {
    const [name, , decision] = row;
    it(`${name}: ${decision}`, () => {
      for (const facts of matching(row)) {
        expect(decideApply(facts), JSON.stringify(facts)).toBe(decision);
      }
    });
  }
});
