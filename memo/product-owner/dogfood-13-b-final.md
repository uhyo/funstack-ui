# Trial 13B, final check on the release candidate

Build: `trial13/final/funstack-ui-0.1.0-beta.26.tgz`, installed fresh in two copies (no lock file, `npm install --prefer-online`); its `SKILL.md` has the `useDeferredValue(query)` rule in both. Copies: `trial13/b-natural` (tag `natural`, app unchanged, port 5184) and `trial13/b-tuned` (tag `tuned`, port 5185). The old build stayed in `trial13/b` for comparison. Chromium and Firefox, Playwright 1.66.0. Type check: zero errors in both copies with the new build.

Not tested, as before: failing reads, WebKit, screen readers, paste into the one-time code field.

## 1. `tuned`, all suites, unchanged app

112 scenario runs (56 per browser: smoke 1, schedule 8, bulk 7, drawer 10, dialog 10, panels 11, tuned 9). **111 passed, 1 failed, 0 regressions.**

| Failure                                                                                               | Verdict                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| bulk / "failing bulk action", assert "button usable again" (Firefox once; Chromium once in 6 repeats) | **My test.** It read `data-pending` in the same moment as the error toast showed. The Button stays pending 27 to 33 ms (Chromium) and 44 to 64 ms (Firefox) after the toast is on screen, and the old build measures the same (`tests/final-pending-lag.mjs`). The test now waits. |

## 2. `natural`, unchanged app, judged again

All suites that describe the natural behaviour pass (smoke, schedule, drawer, dialog, panels: 80 of 80). The tests that assert my tuned behaviour fail there, as they must.

The 8 that needed tuning:

| Interaction                                 | With the release candidate, no change in the app                                                                                                                                                                 |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server field errors                         | **Good now.** After the user changes the doctor, the form submits (2 requests where there was 1).                                                                                                                |
| Bulk actions: focus after the action        | **Good now.** The button that disabled itself keeps the focus with `aria-disabled="true"`, a second Enter sends nothing, and the AlertDialog trigger gets the focus back although it is disabled. Both browsers. |
| Bulk actions: two buttons at once           | Still two requests. Needs the `useOptimistic` flag; the Button page now has this recipe ("Buttons that exclude each other").                                                                                     |
| Messages, several quickly                   | Still "one", "onetwo", "onetwothree". Needs the new recipe (Field page, "A message box").                                                                                                                        |
| Settings switch: what it changes shows late | Same. Rule 7 now says this in words I would have understood the first time, with my exact example.                                                                                                               |
| Column checkboxes                           | Same, same rule.                                                                                                                                                                                                 |
| Drawer initial focus                        | Same; an app choice (`initialFocus`).                                                                                                                                                                            |
| One-time code: focus after unlocking        | Same; the OTP page now shows the fix in its first example.                                                                                                                                                       |
| Empty End field message                     | Same; my own slip.                                                                                                                                                                                               |

So of the 8: 1 is good now and half of another (the focus half of the bulk actions); for 4 more the docs now carry the answer where I would look.

**Did any of the 22 good ones get worse? No.** One thing I had missed in the first trial, and it is the same on the old build: while another save is pending (a settings switch on a slow server), changing the doctor filter or the sort shows the table's fallback "Loading the schedule…" for a moment instead of the old rows. The new rule 8 is about exactly this.

## 3. `tuned`, workarounds removed

Changes (in `b-tuned`, commit on top of `tuned`):

- The server error is returned as `errors` again, not as the form-level `error`.
- After a bulk action the selection is cleared again, and `focusableWhenDisabled` is gone.
- The message box is the docs recipe: `autoReset={false}`, `onSubmit` on the `render` element that adds the message and clears the draft, a hidden id, failure shown at the message with "Send again". My `whilePending="run"`, `useOptimistic` rows and promise chain are gone.
- New: the table loads from one deferred query string (rule 8), with `data-stale` on the body.
- `autoHighlight` removed from both comboboxes (now the default).

Result: **all suites pass, 110 of 110** (the tests for the changed parts rewritten to the new behaviour; one panels scenario about a failing send moved to the tuned suite).

- Server errors: same values blocked (1 request), submit runs after an edit of another field, the same error shows again if it is still true, created once the doctor fits.
- Bulk: the focus stays on the button after the action and after the confirmation dialog.
- Message box: three quick messages in order, the draft written meanwhile is kept, a failed message shows "not sent" with "Send again", which sends once on a double click.
- Rule 8: with a 3 s save pending, the filter, the sort and the search show no fallback, and the rows follow in 210 to 330 ms.

Two flaws in the message box recipe, neither a library bug:

1. **The field is invalid after every send.** It is `required` and the recipe empties it at submit, so it matches `:user-invalid`; inside a `Field.Root` it gets `aria-invalid="true"` and `Field.Error` shows "Please fill out this field." until the next key (`tests/final-chat.mjs`, both browsers). The recipe uses a bare input, where the same state only shows through `:user-invalid` styles. The recipe should say how to avoid it.
2. **"Send again" loses the focus.** The button goes away with the failed state and the focus falls to `<body>`.

## 4. The new behaviour as a user

**Combobox highlighting and Enter: good.**

- "inter" + Enter picks "interpreter" at every speed, also with 0 ms between the keys (it was the typed text 3 of 5 times before). The old repro gives the option in all 70 runs (14 timings, 5 runs each, both browsers).
- Opened by a click, Enter changes nothing. "wh" + Enter twice keeps the one tag. A text without a match is added. "inter", Escape, Enter adds the text "inter" and does not close the drawer.
- Patient search on a 3 s server: Enter pressed twice before the results picks the first result when it comes; the form is not submitted and no error shows. A new name + Enter creates the patient once the results confirm there is no match; typing on drops the waiting Enter.
- One difference between the engines, the same on the old build: a typed tag and then **Tab from the tags field does not add the tag in Chromium** when the field is the last one in the modal drawer (focus leaves the page); Shift+Tab and a click elsewhere add it, and Firefox adds it in all cases (`tests/final-leave.mjs`). The page says Tab uses the text.
- The stale `next` of the first report: not seen in 24 app runs and 63 repro runs.

**Error toasts next to Undo toasts: good.** With three Undo toasts and one waiting, an error shows at once as a fourth; after four failures there are three Undo and three error toasts and "+2 more". All six are in view (about 500 px of a 900 px window) with my old stylesheet, Undo stays clickable, F8 goes to the newest error.

**Server errors after an edit elsewhere: good**, see section 3. An edit that is put back to the same value also allows a submit; the error then simply returns.

**Tables under a pending save: good with rule 8**, see sections 2 and 3. Without it the fallback flashes, as on the old build.

## Counts

- `tuned` unchanged: 111 of 112, the one failure is my test.
- `natural` unchanged: nothing worse; 1 of the 8 tuned interactions is good now, the focus half of a second one too.
- `tuned` with the workarounds removed and the new recipes: 110 of 110.
- Regressions: none.
