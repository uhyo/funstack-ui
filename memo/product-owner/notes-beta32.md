## What's Changed

Ranges of dates: in the Calendar, and as a field with two dates.

### Breaking Changes

- **Types only** (#356): `CalendarRootProps`, `DateFieldRootProps` and `DatePickerRootProps` are now unions. If you extend one of them with an `interface`, or pass it on with `Omit`, use `CalendarRootSingleProps`, `DateFieldRootSingleProps` or `DatePickerRootSingleProps`.

### Features

- **Ranges of dates** (#356): with `selectionMode="range"`, a [Calendar](https://ui.funstack.work/components/calendar#ranges), a [DateField](https://ui.funstack.work/components/date-field#ranges) and a [DatePicker](https://ui.funstack.work/components/date-picker#ranges) have a first and a last day.
  - **One value, one action:** your action runs once for both dates. In a form, `startName` and `endName` give each date its own entry.
  - **Half a range is a draft.** It stays in the field, and the form is refused until the other date is there. In a Calendar without inputs, the form has the saved range until the second pick.
  - In the calendar, the user picks two days in any order, with a preview between them. A range can't go over a disabled day that the calendar has shown. The user can still type one, or skip a month that was never loaded, so check the whole range in your action.
  - Screen readers hear that the end is still to be chosen, and then the whole range. To translate the first text, pass `announce`.

### Fixes

- A pick in a DatePicker dismisses the server error of its Field. In beta.31, the error about the old day stayed.
- A double click on a button that shows a spinner while it closes its dialog no longer presses what is under the dialog (#371).
- In a DatePicker, the arrow keys work again after a double click on the name of the month.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.31...0.1.0-beta.32
