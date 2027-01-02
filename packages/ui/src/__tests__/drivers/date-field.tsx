// DateField as seen by the value-action suite (value-action-suite.tsx) and the native platform
// suite (native-group-platform-suite.tsx): January 2027 in en-US, starting on the 10th; gesture i
// writes the next day's text and tabs away. The suites' values are ISO strings; the action receives a
// `Temporal.PlainDate`, which the driver turns back into one. Only rendered where `Temporal` exists
// (the importing files are skipped on Node 24).
import { act, fireEvent, screen } from "@testing-library/react";
import { expect } from "vitest";
import { DateField } from "../../date-field/index.js";
import type { DateFieldValueChangeDetails } from "../../date-field/index.js";
import type { NativeGroupPlatformDriver } from "../native-group-platform-suite.js";
import { definedProps } from "../value-action-suite.js";

export const VALUES = ["2027-01-10", "2027-01-15", "2027-01-20", "2027-01-25"] as const;
export const field = () => screen.getByRole("textbox") as HTMLInputElement;
export const hidden = () => document.querySelector('input[type="date"]') as HTMLInputElement;
const text = (v: string | null) => v?.replace(/(\d+)-(\d+)-(\d+)/, "$2/$3/$1") ?? "";

export const dateFieldDriver: NativeGroupPlatformDriver<
  string | null,
  DateFieldValueChangeDetails
> = {
  name: "DateField.Root",
  render: ({ value, defaultValue, changeAction, extra }) => (
    <DateField.Root
      name="due"
      locale="en-US"
      today="2027-01-05"
      {...definedProps({ value, defaultValue })}
      {...(changeAction !== undefined && {
        valueChangeAction: (
          next: Temporal.PlainDate | null,
          details: Parameters<typeof changeAction>[1],
        ) => changeAction(next === null ? null : next.toString(), details),
      })}
      {...extra}
    >
      <DateField.Input aria-label="Due" />
      <DateField.Value data-testid="words" />
    </DateField.Root>
  ),
  values: VALUES,
  gesture: async (user, i) => {
    act(() => {
      field().focus();
      fireEvent.change(field(), { target: { value: text(VALUES[i + 1]!) } });
    });
    await user.tab();
  },
  eventType: () => "focusout",
  detailsFields: (i) => ({ reason: "activate", previous: VALUES[i]!, valid: true }),
  expectShown: (v) => {
    expect(field().value).toBe(text(v));
    expect(hidden().value).toBe(v ?? "");
  },
  draft: {
    expectKept: (v) => {
      expect(field().value).toBe(text(v));
      expect(field()).toHaveAttribute("data-unsaved", "");
      // Submitted now, the form posts what the field shows.
      expect(hidden().value).toBe(v ?? "");
    },
    retry: async (user) => {
      act(() => field().focus());
      await user.keyboard("{Enter}");
    },
  },
  readShown: () => field().value,
  shown: text,
  pendingOn: () => [field(), field().parentElement!, screen.getByTestId("words")],
  queryControl: () => screen.queryByRole("textbox"),
  transitionProp: false,
  props: { value: "value", defaultValue: "defaultValue" },
  transitionTypes: [["fsui-date-field"], ["fsui-date-field"], ["fsui-date-field"]],
  setDomValue: (container, v) => {
    container.querySelector("input")!.value = text(v);
  },
  platformDetails: (from) => ({ reason: "platform", previous: from, valid: true }),
  expectResetTarget: () => {},
};
