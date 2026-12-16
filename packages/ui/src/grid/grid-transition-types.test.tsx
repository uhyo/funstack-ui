// View Transition types of Grid (conventions 5.3): `fsui-grid` on every dispatch;
// `fsui-grid-sort` with `fsui-grid-sort-ascending` / `-descending` on a sort dispatch;
// `fsui-grid-select` / `-deselect` on a value dispatch, as Listbox (a range or select-all may carry
// both). The single-gesture rows come from the value-action suite (drivers
// __tests__/drivers/grid.tsx). Isolated: it mocks "react" (see __tests__/transition-type-spy.ts).
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { gridMultipleDriver, gridSingleDriver, gridSortDriver } from "../__tests__/drivers/grid.js";
import { deferred, setupUser } from "../__tests__/helpers.js";
import { addTransitionTypeSpy, recordedTransitionTypes } from "../__tests__/transition-type-spy.js";
import { describeValueTransitionTypes } from "../__tests__/value-action-suite.js";
import { Grid } from "./index.js";

vi.mock("react", async (importOriginal) => {
  const { withTransitionTypeSpy } = await import("../__tests__/transition-type-spy.js");
  return withTransitionTypeSpy(await importOriginal<typeof import("react")>());
});

describeValueTransitionTypes(gridSortDriver);
describeValueTransitionTypes(gridSingleDriver);
describeValueTransitionTypes(gridMultipleDriver);

describe("Grid transition types", () => {
  it("Ctrl+A over a selection that has every row: one dispatch with -deselect", async () => {
    const d = deferred();
    render(
      <Grid.Root selectionMode="multiple" defaultValue={["c"]} valueChangeAction={() => d.promise}>
        <Grid.Table aria-label="x">
          <Grid.Body>
            {["a", "b", "c"].map((v) => (
              <Grid.Row key={v} value={v}>
                <Grid.Cell data-testid={`c-${v}`}>{v}</Grid.Cell>
              </Grid.Row>
            ))}
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>,
    );
    const user = setupUser();
    // b toggled on, then Shift+ArrowUp extends to a: every row is selected.
    act(() => screen.getByTestId("c-b").focus());
    await user.keyboard(" ");
    await user.keyboard("{Shift>}{ArrowUp}{/Shift}");
    addTransitionTypeSpy.mockClear();
    await user.keyboard("{Control>}a{/Control}");
    expect(recordedTransitionTypes()).toEqual(["fsui-grid", "fsui-grid-deselect"]);
    await act(async () => d.resolve());
  });
});
