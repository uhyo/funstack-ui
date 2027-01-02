// The View Transition types of a DatePicker's change: see date-field-transition-types.test.tsx.
import { describe, vi } from "vitest";
import { pickedDriver, typedDriver } from "../__tests__/drivers/date-picker.js";
import { hasTemporal } from "../__tests__/temporal.js";
import { describeValueTransitionTypes } from "../__tests__/value-action-suite.js";

vi.mock("react", async (importOriginal) => {
  const { withTransitionTypeSpy } = await import("../__tests__/transition-type-spy.js");
  return withTransitionTypeSpy(await importOriginal<typeof import("react")>());
});

describe.runIf(hasTemporal)("DatePicker transition types", () => {
  describeValueTransitionTypes(typedDriver);
  describeValueTransitionTypes(pickedDriver);
});
