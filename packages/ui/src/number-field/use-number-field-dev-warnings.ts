"use client";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useLocaleWarning } from "../internal/use-locale-warning.js";
import { isOnGrid } from "./number-field-arithmetic.js";
import type { StepBounds } from "./number-field-arithmetic.js";
import type { NumberFormatter } from "./number-field-format.js";

const isDev = process.env.NODE_ENV !== "production";

/** The Root's props (as given) and derived values the warnings read. */
export interface NumberFieldDevWarningsOptions {
  readonly value: number | null | undefined;
  readonly defaultValue: number | null | undefined;
  readonly min: number | undefined;
  readonly max: number | undefined;
  readonly bounds: StepBounds;
  /** The `step` prop when it is a constraint, else `"any"`. */
  readonly stepConstraint: number | "any";
  readonly stepValid: boolean;
  readonly largeStepValid: boolean;
  readonly formatter: NumberFormatter;
  readonly locale: string | readonly string[] | undefined;
}

/** `NumberField.Root`'s development warnings about its props (design 3.1, 8). */
export function useNumberFieldDevWarnings(options: NumberFieldDevWarningsOptions): void {
  const { value, defaultValue, min, max, bounds, formatter, locale } = options;
  useDevWarning(
    (value !== undefined && value !== null && !Number.isFinite(value)) ||
      (defaultValue !== undefined && defaultValue !== null && !Number.isFinite(defaultValue)),
    isDev &&
      "NumberField.Root: `value` / `defaultValue` must be a finite number or `null`; " +
        `got ${String(value ?? defaultValue)}, treated as empty.`,
  );
  useDevWarning(
    bounds.min !== undefined && bounds.max !== undefined && bounds.min > bounds.max,
    isDev && `NumberField.Root: \`min\` (${String(min)}) is greater than \`max\` (${String(max)}).`,
  );
  useDevWarning(
    !options.stepValid || !options.largeStepValid,
    isDev &&
      "NumberField.Root: `step` and `largeStep` must be positive numbers; using the defaults.",
  );
  useDevWarning(
    options.stepConstraint !== "any" &&
      defaultValue !== undefined &&
      defaultValue !== null &&
      Number.isFinite(defaultValue) &&
      !isOnGrid(defaultValue, bounds),
    isDev &&
      `NumberField.Root: \`defaultValue\` (${String(defaultValue)}) does not fit \`step\` ` +
        `(${String(bounds.step)}, counted from ${String(bounds.min ?? 0)}), so the field is invalid and ` +
        "blocks its form until the user changes it. Remove `step` to accept every number.",
  );
  useDevWarning(
    formatter.warning !== null,
    isDev && `NumberField.Root: ${formatter.warning ?? ""}`,
  );
  useLocaleWarning("NumberField", locale, formatter.locale);
}
