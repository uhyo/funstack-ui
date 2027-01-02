# Trial 14: Guesthouse booking, forms and dates, from the package only

Package: `@funstack/ui@0.1.0-beta.32` from npm, React 19.3.1, Vite 8, TypeScript 7.1 (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).

App and tests: `/tmp/claude-1000/-home-uhyo-repos-funstack-ui/01b83cbb-97d7-446d-9d05-aa3c71dd9753/scratchpad/trial14` (a scratch directory, so the code that matters is quoted here). `src-as-written/` is the first version, `src/` the tuned one, `src/probes.tsx` the minimal repros (`/probe/<name>`), `tests/*.mjs` the Playwright scripts (1.66.0, Chromium and Firefox, own small harness).

## How I worked

- Read in full: `skills/funstack-ui-knowledge/SKILL.md`, `getting-started.md`, the concept pages `dates`, `action-props`, `action-details`, `action-errors`, `pending-and-optimistic`, the locale section of `direction-and-locales`, and the component pages `field`, `calendar`, `date-field`, `date-picker`. Read in part: `text-field` (to the end of the keyboard table), `select` (anatomy, props, Suspense), `number-field` (anatomy, props).
- **Type declarations and dist code: never opened.** `tsc` passed on the first run, apart from my own tsconfig (`allowImportingTsExtensions`). The `Temporal` types came with the package, as the Dates page says.
- Not read before the findings were fixed: the repository, design documents, memos, issues. At the end I read `dogfood-13-b-clinic.md` for the form of this report.
- The fake server: a random delay of 200 to 1500 ms (the tests fix it to one value in that range), switches for failing reads and failing writes, validation, a log of every request. The Garden room is secretly taken on every 13th, so "one of these nights was just taken" can happen although the room was offered.
- Timing was measured inside the page (a sampler on every animation frame, time since the last `pointerdown` or `keydown`), on a production build (`vite preview`), with nothing else running. **My first timing numbers were wrong**: they were taken while an earlier test run was still alive in the background, and showed the DatePicker popup opening after 260 to 350 ms. Measured again on an idle machine it is 50 to 140 ms. I dropped that finding. Firefox timings from headless runs are less steady than Chromium's, so I give Chromium numbers.

## 1. Every interaction

26 interactions. **21 were good as first written, 5 were tuned.** Of the 5: 2 are friction with the library (form reset, a draft that a controlled value cannot replace), 1 is a recipe of the docs that I read wrongly because it is ambiguous (the `key`), 1 is a gap in the docs where React's default is harsh (a failed load of Select options), 1 is the documented hold of a navigation behind a save, which I measured and left as it is.

### New booking (Form, Field, DatePicker range, Select, NumberField, DateField)

| Interaction | Result |
| - | - |
| Stay: pick two nights in the popup | Good as written. First pick shows in the first input with `data-unsaved`, the second closes the popup and focus returns to the Trigger. |
| Stay: keyboard only | Good as written. Type the first night, Alt+ArrowDown opens on it as the first pick, arrows show the preview, Enter picks and focus returns to the input. Escape drops the first pick, a second Escape closes. Escape in an input brings the saved dates back. A last night before the first gives the browser's `min` message when focus leaves the field. |
| Unavailable days that load for each month | Good as written (the `use()` in `Calendar.Month` example). Busy days first, each month requested once, a second visit shows at once. After the first pick the days behind a full day are disabled. Enter on a day that is still busy does nothing, silently, as documented. |
| A month that fails to load, Retry | Good as written (the Error Boundary example). Focus moves from Retry to the days. The popup stays open. |
| Room depends on the dates (options in a `<Suspense>` inside the Select) | Good as written. The date inputs keep `data-pending` until the "Loading rooms…" option is in, then the rooms replace it. A chosen room stays chosen when the list loads again. |
| Rooms fail to load | **Tuned.** I had no Error Boundary around the options, and React then unmounts the whole app (`#root` empty). Inside a `<select>` the fallback can only be an option, so the Retry button has to live outside the Select, wired through a callback. About 35 lines. See Docs. |
| Client validation | Good as written. Empty submit: five messages, focus on the first night. `validate` on the range Field gets `start/end` as the DateField page says; a stay over 14 nights is refused and the action is not called, so no rooms load. Under 18 via `validate` on the birth Field. |
| Server field errors (email taken, too many guests) | Good as written. Shown at the fields, focus to the first, the same values send no request, editing the email clears its error and unblocks. |
| Server error about the range | Good as written, because the DateField page told me the key: the Field has no `name`, and the error goes under `startName`. Focus goes to the first night. Editing either input clears it. Only the first input gets `data-invalid`; for an error about the whole range both would be more honest. |
| Form-level error (blocked address, server down) | Good as written. `Form.Error` shows it, it stays dimmed during the retry, the same values can be sent again. |
| Double click on Book, slow server | Good as written: one request. |
| Edit during the submit, submit again | Good as written, and as documented: the second submit waits, both are sent in order, the form is not reset after the first success. |
| Type a date, then click Book without leaving the input; Enter in a date input | Good as written. The typed date is read and submitted. Enter submits the whole form, so with the room not chosen yet the focus jumps to the room with an error. Native behaviour, and documented. |
| Date of birth (DateField, `max={today}`) | Good as written: `5/17/30` is 1930, month names are read. One edge is suspected bug 2. |
| Reset button, and the reset after a success | **Tuned.** See friction 1. |

### Bookings list (DateField range, Calendar, URL)

| Interaction | Result |
| - | - |
| Filter by a typed range, filter in the URL | **Tuned.** The field was right (inputs pending while the rows load, each change one history entry). But every change replaced the rows with the Suspense fallback, because my Error Boundary with a `key` was around the `<Suspense>`. Fix: the keyed boundary goes inside the `<Suspense>`. See friction 3. |
| Three ranges typed quickly | Good after that fix: the last wins, old rows stay until then. A range in between is requested at most once, and some never; each is a history entry. |
| Back and Forward | Good as written. The controlled value follows the URL. |
| Clear button | **Tuned.** See friction 2: with one date emptied, Clear changed the URL and the rows, but the field kept its old text and its error. |
| Pick a night in the occupancy calendar to filter the list | Good as written. The day is selected at once, `data-pending` until the rows are there. Double click: one navigation. |

### Edit view (fields that save by themselves)

| Interaction | Result |
| - | - |
| Arrival time (Select) | Good as written. Three quick changes: the first and the last are sent, the middle one never. A failed write puts the old value back with a toast. |
| Dates (DatePicker range) | Good as written. Saved after the second pick; the occupancy calendar follows. Refused by the server with `details.keepDraft(message)`: both dates stay, the message is the Field's error, Escape restores. A failing request: a picked range goes back, a typed one stays with `data-unsaved` and Enter retries. All as the page says. |
| Guests (NumberField) | Good as written. ArrowDown three times down to the minimum: one request. A refusal keeps the number with the message; going back to the saved number sends nothing. |
| Notes (TextField as textarea) | Good as written. Blur and Ctrl+Enter save, refusal keeps the text with the message, a failing request keeps the text and shows the toast. |
| Click a link while a save runs | **Tuned only as an experiment.** The save is not lost. The page stays for the whole save, although the URL has changed at once. See friction 4. |

### Occupancy calendar and locales

| Interaction | Result |
| - | - |
| Next month three times quickly, a cached month, a failing month, keyboard (PageUp, arrows) | Good as written. Busy days within about 30 ms of each click, one request for each month, a cached month without busy days. |
| en-US, de-DE, ja-JP | Good as written. One `locale` prop on each Root: the inputs reformat at once, `Format` reads `Tag.Monat.Jahr` and `年/月/日`, the week starts on Monday in German, `5.9.85` is 5 September in German, `1985年5月9日` is read in Japanese, the popup is named by the Field label. See friction 5 for the messages. |

## 2. Friction

Ordered by how much it cost. "Measured" is what the scripts printed; "inferred" is my reading.

### 1. A form reset leaves a required date control half reset (medium to high)

```tsx
const [stay, setStay] = useState<DateRange | null>(null);
<Form.Root action={book}>
  <Field.Root required>
    <DatePicker.Root selectionMode="range" startName="checkin" endName="checkout"
      value={stay} valueChangeAction={setStay}>…</DatePicker.Root>
  </Field.Root>
  <RoomSelect stay={stay} />   {/* options load from `stay` */}
</Form.Root>
```

Expected: after a successful booking, or the Reset button, the form is as at mount: empty dates, `stay` is `null`, the room list says "Pick the dates first".

Measured, both engines, in the app and alone (suspected bug 1): the inputs are empty, **`stay` keeps the old range** (the room list still offers rooms for nights the form no longer shows), and **both inputs have `data-unsaved`**, so with the CSS of the DateField page a fresh form has orange borders. The uncontrolled, required date of birth gets `data-unsaved` too. Without `required`, the reset calls the action with `null` and all is right.

Inferred: the reset makes the field empty, empty is invalid for a required field, and an invalid value is never passed to the action. The TextField page says this for a text ("A form reset to an invalid text saves nothing"); the DateField and DatePicker pages say only "Called … for a form reset". In a create form nothing is "saved" by the action; it only mirrors the value, and the rule then breaks the mirror.

Tune: `onReset={() => setStay(null)}` on the `Form.Root`, and `.input[data-unsaved]:not(:placeholder-shown)` with a `placeholder=" "` on every date input.

### 2. A controlled DateField keeps an unsaved text when its value changes from outside (medium)

```tsx
<DateField.Root selectionMode="range" value={fromUrl} valueChangeAction={toUrl}>…</DateField.Root>
<Button action={() => navigate("/bookings")}>Clear</Button>
```

Measured, both engines, in the app and alone (`/probe/controlled-draft`): the user empties "To" and leaves (one date alone, `data-unsaved`, error). Then `value` becomes `null` (Clear) or another range (a pick in the occupancy calendar). The field still shows `01/05/2027` and an empty input with the error, while the list shows the new filter. Without a draft the value follows.

Expected: a value that my code sets replaces what the field shows, at least when it is `null`.

The TextField page documents this for a text ("A change of a controlled value does not" drop the kept text). The DateField page does not mention it, and there is no way to drop the draft from code. Tune: a counter as the `key` of the Root, raised by Clear. That cannot be used for the pick in the other calendar without remounting the field at every change.

### 3. `key={shown}` and `data-stale` in "Your own content" (medium, docs)

`concepts/pending-and-optimistic.md`: "A `key` must use the deferred value too, as in `key={shown}`. With `key={query}`, the fallback shows."

Measured (`/probe/deferred-key`, both engines): with `<Suspense key={shown}>` the fallback shows in every case: a plain `setState`, my own `startTransition`, a sync Button action, an async one. With the key on a component inside the boundary (`<Suspense><Rows key={shown} /></Suspense>`) the old content stays in every case. The sentence does not say where the key is, and the natural place for "load again" or for an Error Boundary that must reset is around the boundary. That is where I put it, and the list flashed "…" at every filter change.

Measured in the same probe: `data-stale={shown !== query}` is set only when the state is set outside a transition (a plain handler, or after an `await`). When a sync action sets it (`valueChangeAction={setState}`), or a router navigates in a transition, `shown` and `query` change together and the attribute never appears. The control's own `data-pending` is then the only mark. The page shows the recipe only with a state that is set after an `await`, and does not say that it is idle otherwise.

### 4. A link waits for a pending inline save (medium, documented)

Measured (production build, a save of 1500 ms, then a click on "Back to the list"): with the navigation in `startTransition`, the edit view stays for 1590 ms and the list request starts only then, so the list is there after 3080 ms. With an urgent `setState` and `useDeferredValue` in the page, the view changes after 170 ms and the list is there after 1670 ms. The save reaches the server in both.

The skill says this ("React holds your own transitions, such as a navigation, until it has settled"), and its advice is not to return the promise. An inline save must return it, or there is no pending mark and no rollback. So in every edit view with fields that save on blur, the first link click after typing waits for the save. I kept the transition in the app; the urgent variant is behind a flag. Routers navigate in a transition, so the user of a real router cannot choose.

### 5. Validation messages are in the browser's language, not the `locale` (medium to low)

Measured: the Japanese page, in an English browser, shows `Please match the requested format: 年/月/日` and `Please fill out this field.` The docs say so, and the cure is a function `children` on each `Field.Error`. For an app with two locales that means every Field, with a map from `validity` to my own texts, and for `min` and `max` also the formatted limit. The date components know the `locale` and already write the Format in it; the message around it is the only text on the page that does not follow.

### 6. Smaller things

- **Enter in a DateField of a long form submits the form.** Natural for a form, but the date field is the one input where Enter also means "read what I typed". In the booking form it moved the focus to the empty room select with an error, while the rooms were still loading for the dates just entered.
- **Typed dates over full days are accepted**, as documented. The app then shows a room list with no rooms and no reason. The docs name `validate` for this, but `validate` must be synchronous and the full days load for each month, so it can only check months that happen to be in my cache.
- **A dev build felt slower than the production build**: the same pick with a 600 ms request showed its rows after 1010 ms in `vite dev` with StrictMode and after 730 ms in the production build (one run each, idle machine). I did not look for the cause.
- **`announce` for a range is English by default.** The page says so. I did not pass it, so the Japanese and German pages announce English after the first pick (not heard, only read in the docs).

## 3. Suspected library bugs

Each has a page of its own in `src/probes.tsx` and was run again on its own, in both engines, on the dev server and on the production build. (The probes for frictions 2 and 3 ran on the dev server only.)

1. **A form reset of a required date control: `data-unsaved` on the empty input, and the action is not called.** `/probe/reset-single-required`, `/probe/reset-range-required`.

   ```tsx
   <form>
     <DateField.Root required name="d" locale="en-US"
       valueChangeAction={(date, details) => log(`${date} ${details.reason}`)}>
       <DateField.Input aria-label="d" />
     </DateField.Root>
     <button type="reset">Reset</button>
   </form>
   ```

   Type `1/14/2027`, Tab, click Reset. Result: the visible input is empty with `data-unsaved`, the hidden input is empty, the log has only `2027-01-14 activate`. Without `required` the log gets `null platform` and there is no `data-unsaved`. The range DatePicker with `value={stay} valueChangeAction={setStay}` behaves the same: `stay` stays `2027-01-14/2027-01-16` after the reset. At mount the same empty required field has no `data-unsaved`, so a reset form and a new form differ. This may be the intended rule for fields that save (TextField documents it), but for a date it is undocumented, and in a form it is wrong for the user.

2. **A two-digit year in the year of `max`, but after `max`, is not moved a century back.** `/probe/birth`.

   ```tsx
   <DateField.Root locale="en-US" today="2027-01-02" max="2027-01-02" valueChangeAction={…}>
     <DateField.Input aria-label="born" />
   </DateField.Root>
   ```

   | Typed | Result |
   | - | - |
   | `5/17/30` | 1930-05-17, saved |
   | `6/1/28` | 1928-06-01, saved |
   | `1/2/27` | 2027-01-02, saved |
   | `1/3/27` | stays as typed, `data-unsaved`, "Value must be 01/02/2027 or earlier." |
   | `12/31/27` | the same |

   The page says: "If that is after `max`, it is a century earlier." `12/31/27` is after `max`, so it should be 1927-12-31. Inferred: the comparison uses the year only. It meets few users (someone born in the rest of the year, a hundred years ago), so low.

Not a bug, listed so nobody looks for it: the `data-pending` that I saw on the room Select right after a successful submit went away when the rooms had loaded again.

## 4. Docs: wrong, missing, contradictory, hard to find

- **Contradictory, `components/date-field.md`:** "Not included" still lists "A range of two dates. It is planned." The same page has a Ranges section.
- **Ambiguous, `concepts/pending-and-optimistic.md`:** where the `key` goes (friction 3). Say "a key on a component inside the `<Suspense>`, never on the boundary or around it", and say that `data-stale` shows only for state that is set outside a transition.
- **Missing, `components/date-field.md` and `date-picker.md`:** what a form reset does to a required field, and what a controlled value does to an unsaved text (frictions 1 and 2). Both are on the TextField page, which a reader of the date pages has no reason to open.
- **Missing, `components/field.md`:** ranges. The rules "no `name` on the Field, errors under `startName` and `endName`, `validate` gets `start/end`" are only on the DateField page. The DatePicker page, which is where a stay is built, has one line about `startName`. I found the rules because I read all three pages in full.
- **Missing, `components/select.md`, "Options that load later":** a load that fails. The example has a `<Suspense>` inside the select and no Error Boundary. A note that the boundary's fallback must be an option, and that without a boundary the whole tree unmounts, would do. The Calendar page has exactly this for a month, and it worked when copied.
- **Missing: a localised app.** `concepts/direction-and-locales.md` covers `locale`. Nothing lists what stays in the browser's language (validation messages) or in English (`announce` of a range, the default `aria-label`s of Previous, Next and the Trigger) so that I can translate all of it in one pass. I found three of them on three pages.
- **Hard to see:** "Enter submits the form" is one cell in the keyboard table of the DateField page.
- **Right and useful:** every example I copied worked as printed: months that load, the month Error Boundary, the range DatePicker, `keepDraft` with a message, `Form.Error`, the root with the toast viewport. The statements in small print that I tested held: the same values are blocked after a field error, a second submit with other data waits, a picked day goes back and a typed one stays after a failed save, Escape in two steps.

**Rules of the skill that I broke in the first version:** none of the eight. I wrote no `startTransition` around an action, no pending flag, no guard for double clicks. The one `startTransition` is in my 15-line router.

## 5. What I did not test

- WebKit, touch, a phone keyboard, an input method (typed Japanese dates were filled in, not composed).
- A screen reader. Everything about announcements is from the docs or from attributes.
- Server rendering, hydration, a form before hydration, Server Functions. The app renders only in the browser, so "today on the server" and the hydration of a date text were not met.
- `Dialog.Form`, `useActionState` with the `errors` props, `autoReset={false}`, `whilePending="run"`.
- `transition` props and view transitions, `closeOnPick={false}`, `keepMounted` on the popup, a controlled `month`, `weekStartsOn`.
- A range in the always visible Calendar (only single picks there), Shift with a click.
- Time zones other than the browser's, and a day change while the page is open.
- The toasts beyond "one appears" (queue, undo, timers).
- Right-to-left.

## 6. Surprises

Good

- Zero type errors and zero console warnings or errors in the first version of about 1,300 lines (150 of them translations) written without running it, and I never needed the type declarations.
- Three locales from one prop on each Root, with the typed order of day and month following it.
- The range DatePicker by keyboard, and its two-step Escape, were right without a line of mine.
- `keepDraft(message)` puts a server refusal where the user looks, in three different controls, with the same three lines.
- Months that load: no loading state, no race, one request for each month, under quick clicking.
- Quick repeated input never produced a wrong final state or a request out of order, in any control.

Bad

- A reset form is not a new form when a date is required (friction 1).
- A field can show something that my controlled value no longer says, and I cannot correct it without a remount (friction 2).
- The recipe for keeping old content fails if the `key` is one element too high, and nothing warns (friction 3).
- An inline save holds the next navigation for its whole length (friction 4).
- My own mistake in the method: the first timing numbers came from a loaded machine. Anything about latency in a trial needs a run on an idle one before it is written down.
