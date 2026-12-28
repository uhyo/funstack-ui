// The two paths of a dispatch that calls an action (conventions 2.3; testing.md 10.1, "Paths"). The
// shared suites run every row on both: the contract (one call, the awaited promise, `data-pending`,
// the rollback, the reports) is the same, and what differs is asserted per path.
import { beforeEach, describe } from "vitest";
import { countPending } from "../internal/action/pending-actions.js";

export type DispatchPath = "transition" | "event";

/**
 * Runs `rows` on the transition path, then on the event path. For the second run the library's
 * count says that something is pending while React holds nothing, so a row sees its own action
 * settle and commit as on the first. With a real pending save: `dispatch-paths.test.tsx`.
 * `vitest.setup.ts` puts the count back after every row.
 */
export function describeOnBothPaths(rows: (path: DispatchPath) => void): void {
  rows("transition");
  describe("on the event path (another action is pending)", () => {
    beforeEach(() => {
      countPending();
    });
    rows("event");
  });
}
