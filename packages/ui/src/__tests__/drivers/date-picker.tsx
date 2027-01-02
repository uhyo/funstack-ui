// DatePicker as seen by the value-action suite: a typed day (as the DateField's driver), and a day
// picked in an open calendar (`closeOnPick={false}`: the suite's gestures follow each other).
// January 2027 in en-US, starting on the 10th.
import { act, screen } from "@testing-library/react";
import { Calendar } from "../../calendar/index.js";
import { DatePicker } from "../../date-picker/index.js";
import type { DatePickerValueChangeDetails } from "../../date-picker/index.js";
import type { NativeGroupPlatformDriver } from "../native-group-platform-suite.js";
import { definedProps } from "../value-action-suite.js";
import type { ValueActionDriver } from "../value-action-suite.js";
import { dateFieldDriver, field, hidden, VALUES } from "./date-field.js";

type Driver = NativeGroupPlatformDriver<string | null, DatePickerValueChangeDetails>;

const render =
  (props: { readonly defaultOpen?: boolean; readonly closeOnPick?: boolean }): Driver["render"] =>
  ({ value, defaultValue, changeAction, extra }) => (
    <DatePicker.Root
      name="due"
      locale="en-US"
      today="2027-01-05"
      {...props}
      {...definedProps({ value, defaultValue })}
      {...(changeAction !== undefined && {
        valueChangeAction: (
          next: Temporal.PlainDate | null,
          details: Parameters<typeof changeAction>[1],
        ) => changeAction(next === null ? null : next.toString(), details),
      })}
      {...extra}
    >
      <DatePicker.Input aria-label="Due" />
      <DatePicker.Value data-testid="words" />
      <DatePicker.Trigger data-testid="trigger">Open</DatePicker.Trigger>
      <DatePicker.Popup aria-label="Due">
        <DatePicker.Calendar>
          <Calendar.Heading />
          <Calendar.Grid />
        </DatePicker.Calendar>
      </DatePicker.Popup>
    </DatePicker.Root>
  );

export const day = (date: string): HTMLElement =>
  screen.getByRole("cell", {
    hidden: true,
    name: new RegExp(` ${Number(date.slice(8))}, `),
  });

const TYPES = [["fsui-date-picker"], ["fsui-date-picker"], ["fsui-date-picker"]] as const;

export const typedDriver: Driver = {
  ...dateFieldDriver,
  name: "DatePicker.Root",
  label: "DatePicker, typed",
  render: render({}),
  transitionTypes: TYPES,
  pendingOn: (i) => [...dateFieldDriver.pendingOn(i), screen.getByTestId("trigger")],
};

const { draft: _noDraft, ...fieldDriver } = dateFieldDriver;

/** A failed pick goes back to the saved day: there is no text of the user's to keep. */
export const pickedDriver: ValueActionDriver<string | null, DatePickerValueChangeDetails> = {
  ...fieldDriver,
  name: "DatePicker.Root",
  label: "DatePicker, picked",
  render: render({ defaultOpen: true, closeOnPick: false }),
  transitionTypes: TYPES,
  gesture: async (_user, i) => {
    await act(async () => day(VALUES[i + 1]!).click());
  },
  eventType: () => "click",
  expectShown: (v) => {
    dateFieldDriver.expectShown(v);
    if (v === null || hidden().value !== v) return;
    const chosen = document.querySelector('td[aria-selected="true"]');
    if (chosen !== null && chosen !== day(v)) throw new Error(`the calendar shows another day`);
  },
  pendingOn: (i) => [field(), field().parentElement!, day(VALUES[i + 1]!)],
};
