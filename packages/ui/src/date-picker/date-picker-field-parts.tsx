"use client";
import { useLayoutEffect } from "react";
import { DateFieldFormat } from "../date-field/date-field-format.js";
import type { DateFieldFormatProps } from "../date-field/date-field-format.js";
import { DateFieldInput } from "../date-field/date-field-input.js";
import type { DateFieldInputProps } from "../date-field/date-field-input.js";
import { DateFieldLabel } from "../date-field/date-field-label.js";
import type { DateFieldLabelProps } from "../date-field/date-field-label.js";
import type { DateFieldState } from "../date-field/date-field-root.js";
import { DateFieldValue } from "../date-field/date-field-value.js";
import type { DateFieldValueProps } from "../date-field/date-field-value.js";
import { useDatePickerContext } from "./date-picker-context.js";

/** State of `DatePicker.Label`. */
export type DatePickerLabelState = DateFieldState;
/** State of `DatePicker.Input`. */
export type DatePickerInputState = DateFieldState;
/** State of `DatePicker.Format`. */
export type DatePickerFormatState = DateFieldState;
/** State of `DatePicker.Value`. */
export type DatePickerValueState = DateFieldState;

/**
 * Props of `DatePicker.Label`: `DateField.Label`'s. Its `id` is the library's: it names the popup.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export type DatePickerLabelProps = Omit<DateFieldLabelProps, "id">;
/**
 * Props of `DatePicker.Input`: `DateField.Input`'s.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export type DatePickerInputProps = DateFieldInputProps;
/**
 * Props of `DatePicker.Format`: `DateField.Format`'s.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export type DatePickerFormatProps = DateFieldFormatProps;
/**
 * Props of `DatePicker.Value`: `DateField.Value`'s.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export type DatePickerValueProps = DateFieldValueProps;

/**
 * `DateField.Label`, which also names the popup. Owned keys: `id` and those of `DateField.Label`.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export function DatePickerLabel(props: DatePickerLabelProps) {
  const { labelId, registerLabel } = useDatePickerContext("DatePicker.Label");
  useLayoutEffect(registerLabel, [registerLabel]);
  return <DateFieldLabel {...props} id={labelId} />;
}

DatePickerLabel.displayName = "DatePickerLabel";

/**
 * `DateField.Input`. Alt+ArrowDown also opens the popup.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export function DatePickerInput(props: DatePickerInputProps) {
  useDatePickerContext("DatePicker.Input");
  return <DateFieldInput {...props} />;
}

DatePickerInput.displayName = "DatePickerInput";

/**
 * `DateField.Format`.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export function DatePickerFormat(props: DatePickerFormatProps) {
  useDatePickerContext("DatePicker.Format");
  return <DateFieldFormat {...props} />;
}

DatePickerFormat.displayName = "DatePickerFormat";

/**
 * `DateField.Value`.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export function DatePickerValue(props: DatePickerValueProps) {
  useDatePickerContext("DatePicker.Value");
  return <DateFieldValue {...props} />;
}

DatePickerValue.displayName = "DatePickerValue";
