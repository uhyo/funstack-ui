# DatePicker

Status: **accepted** (#356; decided by the user on 2027-01-01). The third date component: a `DateField`, a button and a `Calendar`
in a popover. It adds no date rule of its own; it joins `design/components/date-field.md`,
`calendar.md` and `popover.md`, on the shared rules of `design/dates.md` (conventions 18).

Inputs: those three designs, `design/components/combobox.md` (an input with a popup and one
value), `design/overlay-open-state.md` (3.9), the WAI-ARIA APG date picker dialog example.

A "section N" below is a section of this document; "18.x" is `design/dates.md`.

## Decisions at a glance

1. **The Calendar's parts are used as they are.** `DatePicker.Calendar` is a `Calendar.Root`
   that takes its value, its action and its limits from the picker; inside it the application
   writes `Calendar.Heading`, `Calendar.Grid` and the rest, availability that loads included.
2. **One value, one action.** A day typed in the field and a day picked in the calendar are the
   same request, `valueChangeAction` on `DatePicker.Root`.
3. **A pick closes the popup at once** and the save goes on, as a Select's or a Combobox's pick.
   The close is a fact, not a request, so the save cannot hold it (section 2.1).
4. **The popup is a non-modal dialog in a popover**, opened by a button that is a Tab stop.
5. **A range** is two inputs and one calendar (section 5). It ships after the single day.

## 1. Anatomy

```tsx
import { DatePicker } from "@funstack/ui/date-picker";
import { Calendar } from "@funstack/ui/calendar";

<DatePicker.Root name="due" defaultValue="2026-09-05" valueChangeAction={(date) => saveDue(date?.toString() ?? null)}>
  <DatePicker.Label>Due date</DatePicker.Label>
  <DatePicker.Input />
  <DatePicker.Trigger><CalendarIcon /></DatePicker.Trigger>
  <DatePicker.Format />
  <DatePicker.Popup>
    <DatePicker.Calendar>
      <Calendar.Previous>‹</Calendar.Previous>
      <Calendar.Heading />
      <Calendar.Next>›</Calendar.Next>
      <Calendar.Grid />
    </DatePicker.Calendar>
  </DatePicker.Popup>
</DatePicker.Root>
```

| Part | Element | Notes |
| --- | --- | --- |
| `Root` | `div` | Owns the value (as `DateField.Root`) and the open state (as `Popover.Root`). Takes every prop of `DateField.Root`, and `weekStartsOn`, `open` / `defaultOpen` / `openChangeAction`, `closeOnPick`. |
| `Label`, `Input`, `Format`, `Value` | as `DateField`'s | The same parts under the picker's name. |
| `Trigger` | `button` | Opens and closes the popup. A Tab stop. Default `aria-label`: `"Choose date"` (conventions 11), replaced by the consumer's, followed by the label (section 3). `data-open`, `data-pending`, `data-disabled`. |
| `Popup` | `div popover="auto"` | `role="dialog"`, named by the Label. Anchored to the Root; `side`, `align`, `transition` and content mounting as `Popover.Popup`. |
| `Calendar` | `Calendar.Root`'s `div` | A Calendar wired to the picker: `value`, `valueChangeAction`, `min`, `max`, `today`, `locale`, `weekStartsOn`, `disabled`, `readOnly`. It takes `month` / `defaultMonth` / `onMonthChange` and nothing else of its own. |

`CalendarIcon` is the application's; the library renders no icon.

## 2. What happens

| The user | Result |
| --- | --- |
| Types a date and leaves the field | `date-field.md` 3: the date is requested, or the text stays as an unsaved draft |
| Presses the Trigger (or Alt+ArrowDown in the input) | An open draft is committed first (section 2.2). The popup opens; the calendar shows the month of the shown value, else of today; focus goes to the entry day (`calendar.md` 5) |
| Picks a day | `valueChangeAction(next, details)` is requested. At once: the input shows the day, the popup closes, focus returns to where the user opened it from (section 3). `data-pending` on the Root, the Input and the Trigger until the action settles |
| The action rejects | The input returns to the saved date and the error is reported (conventions 2.4). The popup does not open again |
| Escape, a click outside, focus that leaves the popup (section 3) | The popup closes (a fact, 3.9). Nothing is requested for the value |
| Picks the day that is the value | The popup closes as for any pick; nothing is requested for the value |

- **Open state** is an overlay's (3.9): the Trigger asks; a dismissal and the close of a pick
  are told. `openChangeAction` is the one callback.
- **`closeOnPick={false}`** keeps the popup open: the day shows selected and pending in the
  calendar, as in an inline Calendar.
- **A draft that is not a date** when the popup opens stays in the field; the calendar shows the saved value. A pick ends the draft (section 2.2).
- **The field and the calendar never show two values**: both render the Root's optimistic
  value.
- **Typing while the popup is open** does not happen: focus that gets to the input, by a key or a press, has left the
  popup and closed it (section 3). The exception is a parent that keeps `open={true}`.
- **Availability that loads**: `Calendar.Month` inside `DatePicker.Calendar`, unchanged. A
  typed date is checked by `min` / `max`, by a Field's `validate` and by the action; the
  library does not know the days a month that is not shown would disable.
- **Before hydration** the field works as a DateField. The Trigger opens the popup as a
  Popover's does (popover.md 2.4); its calendar takes no pick until it has hydrated.
- **`disabled` / `readOnly`**: the Trigger is disabled.

### 2.1 The close of a pick is a fact

The library hides the popup in the pick's own event (`hidePopover()`), **after the value action was called and
outside it**, and then tells
`openChangeAction(false, details)` with `kind: "fact"` and `reason: "activate"`. A controlled
parent that keeps `open={true}` gets the popup back, as after any dismissal (3.9.4).

Inside the action the hide would be part of its transition: the popup closes, comes back, and stays until the save
ends (measured in three engines).

The Calendar tells the picker of every pick through its context, which is internal: for the day that is the value it
calls no action. In a range the same holds for a second pick that completes the range that is already the value.

Why not a request, as a `Popover.Close` makes: a request on a Root with `openChangeAction` is a
transition, and the pick has just started the save, so React holds the close until the save
ends. Measured with the Popover and a save of 800 ms, the same in Chromium and Firefox, by
mouse and by Enter:

| The pick closes the popup by | Root | Popup closed after |
| --- | --- | --- |
| `hidePopover()` (a fact) | uncontrolled | 0 ms |
| a Close part (a request) | uncontrolled, no `openChangeAction` | 0 ms |
| a Close part (a request) | uncontrolled or controlled, with `openChangeAction` | 797 to 828 ms |
| the parent's urgent `setOpen(false)` | controlled | 0 ms |

In every row (the popup was opened from the Trigger) the input showed the picked day at once, focus was on the Trigger when the popup had closed, and a save that failed returned the text to the saved day with the popup closed and
focus still on the Trigger. On opening, focus went into the popup (in the picker: to the Grid,
which hands it to the entry day).

### 2.2 A draft, the opening and the pick

**The picker commits an open draft itself, in the opening event, before it asks to open.** The blur alone is too late
when the input still has the focus (Alt+ArrowDown, a Trigger that takes no focus by mouse): the popup
took its entry day first, so the focus was on the saved day while the typed one was selected.

- It is the user's commit, as Enter is: a two-digit year is completed, the text is re-formatted, and the
  request has the opening event.
- The popup opens after React has rendered the value of that commit. So after hydration the picker always opens in
  the Popover's library mode. Before hydration the Trigger's native open stays, and does nothing about a draft.
- The opening does not wait for the save: the calendar shows the optimistic day, and that day is the entry day. With
  `keepMounted` too: a calendar that was away opens on a day it has not shown yet, in the render that opens it, and
  `onMonthChange` is told with `reason: "platform"`. Without a new day it opens on the month the user last looked at.
  The day that last had focus is the entry day (`calendar.md` 5) only while the chosen one is not shown.
- A commit that is refused (not a date, outside `min` / `max`) opens all the same, on the saved day. The text and its
  error stay.
- A press that moved the focus to the Trigger has committed by its blur. Nothing is requested twice.
- A draft that the action has refused is not requested again by an opening, as it is not by a blur. Enter asks again.

**A pick ends any draft, with its error**: the input shows the picked day. So does a pick of the day that is the
value, without a request. If the save of the pick fails, the input shows the saved day and not the old
text, which the user replaced by the pick.

- **A form reset and a value from outside** are DateField's (conventions 3.3.1 rules 10 and 11): a reset leaves no unsaved text and
  tells the action, also for an empty `required` field; another controlled value replaces an unsaved text the user has left. The focus in
  the popup counts as in the field, so a half-picked range is not replaced while the popup is open.
- **`details.keepDraft(message?)`** on a pick keeps the picked day in the input as an unsaved text, with the message as the Field's error:
  the action asked for it. A throw and a rejection do not.
- **A picked day that a Field's `validate` refuses** is not requested. It stays in the input as an unsaved text with its
  error, as a typed one does (3.3.1). The popup closes and the focus returns as for any pick, because the close is a fact of the
  pick and not of the save, and the error is spoken there, as after a commit key.
- **A pick is the user's edit**: it dismisses a server error of the Field, as typing does (`field-form.md` 3.4).
- **A requested pick is announced** once, as a typed day is (`date-field.md` 6, `announce`): the focus can return to the Trigger,
  which does not say the day. After the hide, because a move of focus can cut an announcement off. Nothing is announced
  for the day that is the value.

## 3. Focus, keys, ARIA

- Trigger: named "Choose date Due": `aria-labelledby` has its own id and the label's, as the buttons of a NumberField
  (`number-field.md` 8.4), so that two pickers on a page can be told apart. `aria-haspopup="dialog"`; the popup's state is the platform's (a `popovertarget`
  invoker, conventions 3.2).
- Input: Alt+ArrowDown opens the popup. The plain arrow keys stay the caret's.
- Popup: focus moves to the Calendar's Grid, which hands it to the entry day. Tab moves through
  the calendar's controls and leaves the popup (no trap). On close focus
  returns to the Input if the Input had it when the popup opened (Alt+ArrowDown, or a Trigger that takes no
  focus by mouse, as in Safari on a Mac), so that a user who was typing goes on there. Else it goes to
  the Trigger, never to another element of the page.
- In the popup the keys are the Calendar's.
- **Focus that leaves the popup for another element closes it**, as a Combobox's listbox: a dismissal (`"dismiss"`, a fact, with the
  `focusout` as its event). Focus stays where the user sent it. Judged by where it arrives (`relatedTarget`): focus that
  falls to nothing (a day that goes with its month, a window switch) is no leave. Focus that leaves the document is one. Not as in
  a Popover, which stays open (`popover.md` 6.3). A press on the Trigger moves no focus while the popup is open: it would
  close the popup, and its click would open it again.
- **A press on plain text in the popup is no leave** (the Heading, the app's own text). The popup has `tabindex="-1"` and takes the focus; without it the
  focus would go to a focusable element around the picker (a Dialog, a Popover, a `Tabs.Panel`, `<main tabindex="-1">`) and close the
  popup. At the click the focus goes back to the day, unless the user has selected text in the popup: a move of focus, or a prevented
  `mousedown`, would drop the selection.
  While the focus is on the popup, an arrow key gives it to the day too: no click comes after a release outside, or a press on a
  natively disabled button.
- **Where Tab goes**: the Root is the `source` of the popup, so the browser puts the popup right after the Root's start. Tab
  leads to the Input, Shift+Tab to what is before the Root.

## 4. Forms and Field

The Input is the control, as a DateField's: the hidden `<input type="date">` posts the ISO date
and carries the validity. A pick writes it at once, so a submission right after a pick posts the
picked day.

## 5. A range

```tsx
<DatePicker.Root
  selectionMode="range"
  startName="from" endName="to"
  defaultValue={{ start: "2027-01-10", end: "2027-01-14" }}
  valueChangeAction={(range) => saveStay(range && { from: range.start.toString(), to: range.end.toString() })}
>
  <DatePicker.Label>Stay</DatePicker.Label>
  <DatePicker.Input range="start" aria-label="First night" />
  <DatePicker.Input range="end" aria-label="Last night" />
  <DatePicker.Trigger />
  <DatePicker.Popup>
    <DatePicker.Calendar>
      <Calendar.Heading />
      <Calendar.Grid />
    </DatePicker.Calendar>
  </DatePicker.Popup>
</DatePicker.Root>
```

The value is `calendar.md` 6's (`{ start, end }` or `null`), and the same form works on
`DateField.Root` without a calendar.

- **Two inputs, one field.** `Input` takes `range="start"` or `range="end"`, and so does `Value` (default: the start). Each is a DateField input with its own text and its own hidden
  `<input type="date">` (`startName`, `endName`). The Root is `role="group"`, named by the
  Label. **A half range is the field's draft**: the four rules below follow from that.
- **One request for the pair.** A commit of either input requests `{ start, end }` when both
  hold a date, the pair is valid and it differs from the value; both empty requests `null`.
- **One date alone** is an unsaved draft, and nothing is requested. The input with the date shows
  it, the other is empty, the Root and both inputs have `data-unsaved`, and the saved range stays
  the value. **No error shows while the focus is in the Root**, so going from the start to the
  end, or on to the Trigger and the calendar, shows none. When the focus leaves the Root, or at a submission, the empty input has the
  browser's message for a required field (its hidden input is `required` while the other holds a
  date), and the form is refused: it posts what it shows, or nothing (`field-form.md` 7.6).
- **A save that fails while a draft is open in the pair changes nothing that the inputs show**: text in either input that no
  commit has read yet, or a half range. The half that was requested keeps its date as an unsaved draft beside the one being typed, and the
  next commit requests what both show. So for a typed and for a picked half, for a throw, a rejection and `details.reject()`; the
  failure is reported as always. `details.keepDraft(message)` shows its message too (in a Field), unless the user has replaced the refused date already.
  A half whose requested date is the saved one is no draft. With no draft open (the focus alone is none) it is as in a single field.
  Escape in the input that is being edited takes that edit back alone, and the next one the half of the failed save. That half is a refused draft
  (conventions 2.4.2): Enter requests it again, and leaving the field does not.
- **The order is the platform's check**: the hidden end input's `min` is the start (or `min`,
  if that is later), so an end typed before the start is `rangeUnderflow` on the end input, with
  the browser's message, which names the start. **The two are not swapped**: that would move a
  text the user typed into the other input. It shows as any invalid value does, at the commit
  of the pair. The library ships no string for either message.
- **In the calendar** the first pick is the anchor, and it is the same as typing the start: the
  start input shows it and the end input is empty, both unsaved, although a range is saved. The
  second pick requests the pair and closes the popup; the calendar orders its two picks itself
  (`calendar.md` 6).
- **A close without the second pick keeps that start**: a light dismiss, and the focus leaving
  the popup (section 3), for example a click into the end input to type the end there. **Only
  Escape takes it back**, in the popup as in an input: the anchor is dropped and the inputs show
  the saved range again. One Escape, one layer (conventions 15): that Escape leaves the popup open, and the next one
  closes it.
- **What a screen reader is told**: the calendar announces the first pick (`calendar.md` 6), the Root the range, typed or
  picked, by its own `announce(range, state)`. `DatePicker.Calendar announce` is asked about the first pick only.
- **In a Field** (`field-form.md` 7.1, 7.2) the group is the one control, with the Field's label and description. The input at fault
  is the start if that is invalid, else the end: the Field reads its validity, and a refused submission focuses it. `aria-invalid` and
  the error's id are on every input that has an error: on both for two unread texts, for an empty range that is `required`, and for server errors under both names. A refusal (`details.keepDraft(message)`) and a message of `validate` are about the pair, and are on the end.
  - **`validate`** gets the range as one string, `"2027-01-10/2027-01-14"` (18.2 rule 4), and `""` for none. Its `formData` has the two
    entries. It is not run for half a range, for an end before its start, nor beside a text that is not a date: there is no value to judge.
  - **Server errors**: the entries under `startName` and `endName` both show, the start's first, and each marks its own input.
    An edit of either input dismisses both, and so does a pick, the first one too.
  - A `name` on the `Field.Root` has no effect, and warns in development.
- **Focus** after the second pick and after the Escape that closes goes where the single picker sends it
  (section 3): to the input that had it when the popup opened, start or end, else to the Trigger.
- **A typed date moves the anchor**: with the popup closed, a start typed alone is the anchor
  the calendar opens with, in its month. One that cannot be picked (outside `min` / `max`, a disabled day) is none there, until it can be.

## 6. Not in the first version

- Two months side by side (`Calendar.Grid offset`, `calendar.md` 12: not built).
- Presets ("next week"), a time, a native picker on touch (18.8).
- Typing while the popup is open; a calendar that follows the draft.

## 7. To verify at implementation

- Real Safari: a Trigger that takes no focus by mouse was only simulated.
- Alt+ArrowDown in the input on macOS (Option+Down moves the caret to the end of a field
  there).
- A screen reader: the Trigger's name, the dialog's name, the day that takes focus.
