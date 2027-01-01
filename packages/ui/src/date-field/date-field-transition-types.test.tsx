// The View Transition types of a DateField's change (design/components/date-field.md 7): the rows
// come from the value-action suite; see __tests__/transition-type-spy.ts.
import { describe, vi } from "vitest";
import { dateFieldDriver } from "../__tests__/drivers/date-field.js";
import { hasTemporal } from "../__tests__/temporal.js";
import { describeValueTransitionTypes } from "../__tests__/value-action-suite.js";

vi.mock("react", async (importOriginal) => {
  const { withTransitionTypeSpy } = await import("../__tests__/transition-type-spy.js");
  return withTransitionTypeSpy(await importOriginal<typeof import("react")>());
});

describe.runIf(hasTemporal)("DateField transition types", () => {
  describeValueTransitionTypes(dateFieldDriver);
});
