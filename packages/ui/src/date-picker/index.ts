// Ships the platform attribute typings with this subpath (conventions 7.4). Type-only: the built
// JS has no import of it.
import "../internal/platform-attributes.js";
import { DatePickerCalendar } from "./date-picker-calendar.js";
import {
  DatePickerFormat,
  DatePickerInput,
  DatePickerLabel,
  DatePickerValue,
} from "./date-picker-field-parts.js";
import { DatePickerPopup } from "./date-picker-popup.js";
import { DatePickerRoot } from "./date-picker-root.js";
import { DatePickerTrigger } from "./date-picker-trigger.js";

/**
 * A text field for a date with a calendar in a popover: `Root` (`div`) > `Label`, `Input`, `Format`,
 * `Value` (the parts of `DateField`), `Trigger` (`button`) and `Popup` (`div[popover][role=dialog]`) >
 * `Calendar` (a `Calendar.Root`; the parts of `Calendar` go in it). A typed and a picked day are the same
 * request. A pick closes the popup at once, and the save goes on.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export const DatePicker = {
  Root: DatePickerRoot,
  Label: DatePickerLabel,
  Input: DatePickerInput,
  Format: DatePickerFormat,
  Value: DatePickerValue,
  Trigger: DatePickerTrigger,
  Popup: DatePickerPopup,
  Calendar: DatePickerCalendar,
} as const;

export type {
  DatePickerRootProps,
  DatePickerRootSingleProps,
  DatePickerRootRangeProps,
  DatePickerRootRangeState,
  DatePickerRangeValueChangeDetails,
  DatePickerRootState,
  DatePickerState,
  DatePickerValueChangeDetails,
  DatePickerOpenChangeDetails,
} from "./date-picker-root.js";
export type {
  DatePickerLabelProps,
  DatePickerLabelState,
  DatePickerInputProps,
  DatePickerInputState,
  DatePickerFormatProps,
  DatePickerFormatState,
  DatePickerValueProps,
  DatePickerValueState,
} from "./date-picker-field-parts.js";
export type { DatePickerTriggerProps, DatePickerTriggerState } from "./date-picker-trigger.js";
export type {
  DatePickerPopupProps,
  DatePickerPopupState,
  DatePickerSide,
  DatePickerAlign,
} from "./date-picker-popup.js";
export type { DatePickerCalendarProps, DatePickerCalendarState } from "./date-picker-calendar.js";
