import { describe, expectTypeOf, it } from "vitest";
import type { ChangeReason, Rejectable } from "../internal/types.js";
import { Grid } from "./index.js";
import type {
  GridMultipleValueChangeDetails,
  GridRootState,
  GridSort,
  GridSortChangeDetails,
  GridValueChangeDetails,
} from "./index.js";

/**
 * Value types (conventions 9.4.1; testing.md 10.1 "Value types (type)"; grid.md 10).
 * `expectTypeOf` is a no-op at runtime; `pnpm typecheck` (`tsc` over the test files) makes these
 * fail, including an unused `@ts-expect-error`. Nothing here is rendered.
 */
type Id = "ann" | "bob";
const id = "ann" as Id | null;
const ids = ["ann"] as Id[];

describe("Grid value types", () => {
  it("none (the default): the sort types `next`, the details and the state; no value props", () => {
    const none = (
      <Grid.Root
        sortChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<GridSort | null>();
          expectTypeOf(details).toEqualTypeOf<GridSortChangeDetails & Rejectable>();
          expectTypeOf(details.reason).toEqualTypeOf<ChangeReason>();
          expectTypeOf(details.previous).toEqualTypeOf<GridSort | null>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<GridRootState<undefined>>();
          return null;
        }}
      </Grid.Root>
    );
    // @ts-expect-error -- no value without a selection mode
    const noValue = <Grid.Root value="ann" />;
    void none;
    void noValue;
  });

  it("single: `V | null`", () => {
    const single = (
      <Grid.Root
        selectionMode="single"
        value={id}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Id | null>();
          expectTypeOf(details).toEqualTypeOf<GridValueChangeDetails & Rejectable>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<GridRootState<Id | null>>();
          return null;
        }}
      </Grid.Root>
    );
    void single;
  });

  it("multiple: `readonly V[]` in, `V[]` out, the diff typed", () => {
    const multiple = (
      <Grid.Root
        selectionMode="multiple"
        value={ids}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Id[]>();
          expectTypeOf(details).toEqualTypeOf<GridMultipleValueChangeDetails<Id> & Rejectable>();
          expectTypeOf(details.added).toEqualTypeOf<readonly Id[]>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<GridRootState<readonly Id[]>>();
          return null;
        }}
      </Grid.Root>
    );
    void multiple;
  });

  it("Status requires colSpan", () => {
    // @ts-expect-error -- the server cannot count the columns
    const status = <Grid.Status>Loading</Grid.Status>;
    void status;
  });
});
