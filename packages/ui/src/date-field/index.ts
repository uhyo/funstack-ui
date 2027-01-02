// Ships the platform attribute typings with this subpath (conventions 7.4). Type-only: the built
// JS has no import of it.
import "../internal/platform-attributes.js";
import { DateFieldFormat } from "./date-field-format.js";
import { DateFieldInput } from "./date-field-input.js";
import { DateFieldLabel } from "./date-field-label.js";
import { DateFieldRoot } from "./date-field-root.js";
import { DateFieldValue } from "./date-field-value.js";

/**
 * A text field for a date: `Root` (`div`, owns the day), `Label`, `Input` (the visible
 * `input[type=text]` plus a visually hidden native `input[type=date]` that posts the ISO date and
 * carries the constraints), `Format` (the expected format, the input's description) and `Value`
 * (the day in words). The user types a date the way their locale writes it; a blur or Enter reads
 * it and requests the day through `valueChangeAction`. A text that is not a date stays in the
 * field, unsaved, and blocks the form.
 *
 * @see https://ui.funstack.work/components/date-field
 */
export const DateField = {
  Root: DateFieldRoot,
  Label: DateFieldLabel,
  Input: DateFieldInput,
  Format: DateFieldFormat,
  Value: DateFieldValue,
} as const;

export type {
  DateFieldRootProps,
  DateFieldRootSingleProps,
  DateFieldState,
  DateFieldRootState,
  DateFieldLabelState,
  DateFieldInputState,
  DateFieldFormatState,
  DateFieldValueState,
  DateFieldValueChangeDetails,
} from "./date-field-root.js";
export type {
  DateFieldRootRangeProps,
  DateFieldRootRangeState,
  DateFieldRangeValueChangeDetails,
} from "./use-date-range-root.js";
export type { DateFieldLabelProps } from "./date-field-label.js";
export type { DateFieldInputProps } from "./date-field-input.js";
export type { DateFieldFormatProps } from "./date-field-format.js";
export type { DateFieldValueProps } from "./date-field-value.js";
