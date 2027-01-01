// View Transition types of Calendar (conventions 5.3): fsui-calendar alone for a pick, with -next
// or -prev for a month change. Rows of a pick come from the value-action suite.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { calendarDriver } from "../__tests__/drivers/calendar.js";
import { flushTasks } from "../__tests__/helpers.js";
import { hasTemporal } from "../__tests__/temporal.js";
import { addTransitionTypeSpy, recordedTransitionTypes } from "../__tests__/transition-type-spy.js";
import { describeValueTransitionTypes } from "../__tests__/value-action-suite.js";
import { Calendar } from "./index.js";

vi.mock("react", async (importOriginal) => {
  const { withTransitionTypeSpy } = await import("../__tests__/transition-type-spy.js");
  return withTransitionTypeSpy(await importOriginal<typeof import("react")>());
});

describe.runIf(hasTemporal)("Calendar transition types", () => {
  describeValueTransitionTypes(calendarDriver);

  it("a month change carries the direction", async () => {
    render(
      <Calendar.Root defaultMonth="2027-01" locale="en-US">
        <Calendar.Previous data-testid="previous" />
        <Calendar.Heading />
        <Calendar.Next data-testid="next" />
        <Calendar.Grid />
      </Calendar.Root>,
    );
    for (const [button, type] of [
      ["next", "fsui-calendar-next"],
      ["previous", "fsui-calendar-prev"],
    ] as const) {
      addTransitionTypeSpy.mockClear();
      await act(async () => void fireEvent.click(screen.getByTestId(button)));
      await flushTasks(2);
      expect(recordedTransitionTypes()).toEqual(["fsui-calendar", type]);
    }
  });
});
