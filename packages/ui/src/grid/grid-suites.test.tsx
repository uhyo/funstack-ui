// Grid's sort and selection against the value-action conformance suite (drivers in
// __tests__/drivers/grid.tsx).
import { gridMultipleDriver, gridSingleDriver, gridSortDriver } from "../__tests__/drivers/grid.js";
import { describeValueAction } from "../__tests__/value-action-suite.js";

describeValueAction(gridSortDriver);
describeValueAction(gridSingleDriver);
describeValueAction(gridMultipleDriver);
