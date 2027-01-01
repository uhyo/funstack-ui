import { useState } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { DateLike, MonthLike } from "../index.js";
import type { Rejectable } from "../internal/types.js";
import { Calendar } from "./index.js";
import type {
  CalendarDayState,
  CalendarMonthChangeDetails,
  CalendarRootState,
  CalendarValueChangeDetails,
} from "./index.js";

/**
 * Dates in the types (design/dates.md 18.3; testing.md 10.1 "Value types (type)"). `expectTypeOf`
 * is a no-op at runtime; `pnpm typecheck` makes these fail. Nothing here is rendered.
 */
const date = {} as Temporal.PlainDate;
const month = {} as Temporal.PlainYearMonth;

describe("Calendar types", () => {
  it("props take a Temporal value or a string; actions and states give Temporal values", () => {
    const calendar = (
      <Calendar.Root
        value={date}
        min="2027-01-01"
        month={month}
        onMonthChange={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Temporal.PlainYearMonth>();
          expectTypeOf(details).toEqualTypeOf<CalendarMonthChangeDetails>();
        }}
        valueChangeAction={(next, details) => {
          expectTypeOf(next).toEqualTypeOf<Temporal.PlainDate | null>();
          expectTypeOf(details).toEqualTypeOf<CalendarValueChangeDetails & Rejectable>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<CalendarRootState>();
          return null;
        }}
      </Calendar.Root>
    );
    void calendar;
    expectTypeOf<DateLike>().toEqualTypeOf<Temporal.PlainDate | string>();
    expectTypeOf<MonthLike>().toEqualTypeOf<Temporal.PlainYearMonth | string>();
    expectTypeOf<CalendarDayState["date"]>().toEqualTypeOf<Temporal.PlainDate>();
  });

  it("a Server Function's wrapper, as the docs write it", () => {
    const save = async (_date: string): Promise<void> => {};
    const saveOrClear = async (_date: string | null): Promise<void> => {};
    void (<Calendar.Root valueChangeAction={(next) => next && save(next.toString())} />);
    void (<Calendar.Root valueChangeAction={(next) => saveOrClear(next?.toString() ?? null)} />);
  });

  it("a state setter is the action and the handler", () => {
    function App() {
      const [value, setValue] = useState<Temporal.PlainDate | null>(null);
      const [shown, setShown] = useState<MonthLike>("2027-01");
      return (
        <Calendar.Root
          value={value}
          valueChangeAction={setValue}
          month={shown}
          onMonthChange={setShown}
        />
      );
    }
    void App;
  });

  it("a Date or a number is no date", () => {
    // @ts-expect-error A `Date` is a moment, not a day.
    const a = <Calendar.Root value={new Date()} />;
    // @ts-expect-error No timestamps.
    const b = <Calendar.Root min={0} />;
    // @ts-expect-error Ranges are not built (#356).
    const c = <Calendar.Root selectionMode="range" />;
    void [a, b, c];
  });
});
