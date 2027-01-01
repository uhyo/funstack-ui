// Calendar as seen by the value-action suite (value-action-suite.tsx): January 2027, starting from
// the 10th; the gestures click the 15th, 20th and 25th. The suite's values are ISO strings; the
// action receives a `Temporal.PlainDate`, which the driver turns back into one. Only rendered
// where `Temporal` exists (the importing files are skipped on Node 24).
import { screen } from "@testing-library/react";
import { expect } from "vitest";
import { Calendar } from "../../calendar/index.js";
import type { CalendarValueChangeDetails } from "../../calendar/index.js";
import type { ValueActionDriver } from "../value-action-suite.js";
import { definedProps } from "../value-action-suite.js";

const VALUES = ["2027-01-10", "2027-01-15", "2027-01-20", "2027-01-25"] as const;
const day = (date: string) => screen.getByTestId(date);
const grid = () => screen.getByRole("grid");
const selected = () =>
  [...document.querySelectorAll<HTMLElement>('td[aria-selected="true"]')].map(
    (el) => el.dataset.testid ?? "",
  );
const posted = () =>
  [...document.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="due"]')].map(
    (el) => el.value,
  );

export const calendarDriver: ValueActionDriver<string | null, CalendarValueChangeDetails> = {
  name: "Calendar.Root",
  render: ({ value, defaultValue, changeAction, extra }) => (
    <Calendar.Root
      name="due"
      locale="en-US"
      defaultMonth="2027-01"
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
      <Calendar.Heading />
      <Calendar.Grid>
        <Calendar.Month>
          <Calendar.Days>
            {(date) => <Calendar.Day date={date} data-testid={date.toString()} />}
          </Calendar.Days>
        </Calendar.Month>
      </Calendar.Grid>
    </Calendar.Root>
  ),
  values: VALUES,
  gesture: (user, i) => user.click(day(VALUES[i + 1]!)),
  eventType: () => "click",
  detailsFields: (i) => ({ reason: "activate", previous: VALUES[i]! }),
  expectShown: (v) => {
    expect(selected()).toEqual(v === null ? [] : [v]);
    expect(posted()).toEqual(v === null ? [] : [v]);
  },
  readShown: () => selected().join(","),
  shown: (v) => v ?? "",
  pendingOn: (i) => [grid(), day(VALUES[0]), day(VALUES[i + 1]!)],
  pendingOff: (i) => VALUES.filter((v) => v !== VALUES[0] && v !== VALUES[i + 1]).map(day),
  queryControl: () => screen.queryByRole("grid"),
  transitionProp: false,
  props: { value: "value", defaultValue: "defaultValue" },
  transitionTypes: [["fsui-calendar"], ["fsui-calendar"], ["fsui-calendar"]],
};
