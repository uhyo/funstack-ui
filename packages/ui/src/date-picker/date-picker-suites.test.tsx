// DatePicker in the shared suites: a typed day is a DateField's, a picked one a change of the same
// value (design/components/date-picker.md, decision 2).
import { describe } from "vitest";
import { pickedDriver, typedDriver } from "../__tests__/drivers/date-picker.js";
import { describeNativeGroupPlatform } from "../__tests__/native-group-platform-suite.js";
import { hasTemporal } from "../__tests__/temporal.js";
import { describeValueAction } from "../__tests__/value-action-suite.js";

describe.runIf(hasTemporal)("DatePicker, shared suites", () => {
  describeValueAction(typedDriver);
  describeNativeGroupPlatform(typedDriver);
  describeValueAction(pickedDriver);
});
