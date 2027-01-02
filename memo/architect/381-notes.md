# #381 file upload: working notes (2027-01-02)

Design: `design/components/file-upload.md`. Research: `docs/research/file-upload.md`. Probes: `probes-381/`.

## Decisions and why

- One component. `uploadAction` present or absent is the only switch. `name` always means "what the form gets".
- The native input holds the files in both modes. That gives `required`, form data, reset and the screen reader's
  text for free. With `uploadAction` the input loses its `name` after hydration; hidden inputs carry the strings.
- Trigger = label around a visually hidden input (Slider.Thumb exception). A button with `input.click()` was the
  other way: cleaner role ("button"), dead before hydration. The task asks for the form model to work before
  hydration, so the label.
- Library-held list, not TagGroup's consumer list: File objects and in-flight uploads exist only in the page.
  Uploaded items stay in the list (an "uploads" panel); an app that shows its own data filters them in the List
  function. No rule by return value.
- An upload is not a React transition. Otherwise every transition in the app waits for minutes (2.3 item 5). So: the
  event path always, urgent list (the Toast queue's reasoning), not counted in 2.3.1.
- Failure keeps the file = 2.4.2's table. `keepDraft(message)` is reused on purpose; a new name would be a second word
  for the same refusal.
- Refused files are a message, not rows: 90 of 100 over `maxFiles` must not be 90 rows. Reuses the Field's refusal
  message (not a constraint, gone at the next edit).
- Three at once: browsers allow 6 connections per host on HTTP/1.1; Uppy's XHR default is 5; 3 leaves room for the
  app's own requests. A prop was rejected (owner: no small behaviour props); it is open question 2.
- Unmount aborts, hide continues: tested by `isConnected` in a passive cleanup (probe).
- A submit during uploads waits, outside the Form's transition. Needs a Form rule: open question 1.

## Rejected

- `value` / `valueChangeAction` of ids: the parent would need names for ids it never saw.
- Transparent input stretched over the zone (native drop before hydration): content inside the zone could not be
  interactive, and a native drop replaces where the library adds.
- Click anywhere in the DropZone opens the picker: Ark and react-dropzone both need an opt-out for it.
- Dedupe by name, size and date: two pasted screenshots are equal by that test.
- A page-wide `beforeunload` while uploading: the app's.
- `show-picker` invoker command for a real button before hydration: not in the compat data, no engine.

## For implementation

- WebKit on this machine: see `memo/developer/issue-333.md`; it also needs `libgles2` and `libva2`, `libva-drm2`.
- `ariaNotify` is missing in the Playwright WebKit 27.2 build.
- Firefox: the first file chooser of a fresh page was missed once (a flake in the probe's first run); the rerun and
  the extended run opened it every time.
- The CDP drag (`Input.dispatchDragEvent` with `files`) gives real drops in Chromium, folders included. It does not
  navigate on a missed drop, so that rule needs a human check.
- Same file picked again while the input holds it: does `change` fire? Not measurable with Playwright. If it does
  not, empty a second, nameless input per pick instead (React Aria empties `value` before each open).

## The held press (field-form.md 3.6.2, 2027-01-03): cases, one by one

Each: the steps, and what the rule gives. For dev-381 to turn into test rows. The reviewer's full list had not arrived when this was written;
cases 1 to 4 are the ones the lead named, the rest are mine. Add the others here when they arrive.

1. One file (no `multiple`), press, pick another file during the wait. The new file uploads, so the press stays held; sent with the new file's
   value and nothing of the old one (rules 1, 2).
2. A `formaction` submission runs (React's), the user adds a file and presses the normal button, the first succeeds and React resets the form. The
   held press is dropped, the uploads are cancelled, and it is reported (rule 6). With the Form's own submission in flight instead: no reset while
   the press is held (rule 6), the second is made after the uploads.
3. A Field `validate` that reads the files: it runs at the press (a failure refuses at once) and again when the submission is made, on the files of
   that moment (rule 2).
4. Two FileUploads, press while B uploads, remove an uploaded file from A. A's file is not in the form at the sending, so it is not sent (rule 2).
5. Press with Enter in a text field, upload ends, nothing typed since: sent at once, focus still in the field (rule 2).
6. Press, type in another field, upload ends mid-word: sent at the field's `change` or blur, or 2 seconds after the last `input`, with the text of
   then. A press in that time sends at once (rules 2, 5).
7. Press, remove the only file of a `required` FileUpload, the other upload ends: refused with the browser's message, focus on the Trigger's
   input, `pending` ends (rule 2).
8. Press "Save draft", press "Publish", upload ends: one submission, with Publish's entry (rule 5).
9. Press, the upload throws: nothing sent, the message shows at the control, focus to the Trigger's input, spoken; `pending` ends (rule 4). With
   `details.reject()`: the file is gone and the submission is made without it.
10. Press, reset button: nothing sent, nothing said. `form.reset()` from code: nothing sent, reported (rule 6).
11. Press in a dialog, Escape, content unmounts, upload ends: the action is called once with the data of the unmount plus the upload's value in
    its place. The upload fails instead: not called, reported once. The form was not valid at the unmount: not called, reported (rule 7).
12. Press, the FileUpload alone unmounts (a conditional field): its uploads are cancelled, the press is made from the rest of the form (rule 7).
13. Press, add a file after the first upload ended but before the submission was made (the user was typing): held again until it ends (rule 2).
14. A submitter with `formaction`, press while an upload runs: held, then React's path runs it with that submitter; no message (rule 2).
15. A FileUpload without `name`, or disabled, uploading: the press is not held (rule 1).
16. A plain `<form>`: refused with "Wait until the files are uploaded." (unchanged).

## The review's 12 findings (against e9b84c3a) under the held press

1. `onChange` of the form calls `requestSubmit()` at a pick: the file's upload runs from the `change` event, so the press is held and the file is
   sent (rule 1, "runs until its value is in the form").
2. Single, required: pick a, press, pick b: b uploads, the press stays held, sent with b (rules 1, 2). My case 1.
3. Two FileUploads, A required: press, A ends, remove A's file, B ends: refused at the sending by A's `required`, message and focus at A (rule 2).
4. An upload fails while an Activity hides the FileUpload: the constraint is written at the settle, so the next submit is refused; the control is a
   hidden control of a refused attempt: reveal request, else label and message spoken (rule 4). With a press held: the press ends the same way.
   `keepDraft` there: its message is the constraint's.
5. `formaction` button while a press is held: it replaces the submitter; one submission, React's (rules 2, 5). No refusal any more.
6. The plain-form message outside a Field that stayed for good: it ends with the last upload (file-upload.md 7). In a Form.Root there is no such
   message any more.
7. A `formaction` submission runs, a normal press is held, React resets: dropped and reported (rule 6). My case 2.
8. Dismissed dialog, content kept, upload ends with `keepDraft`: the form is not rendered, so the failure is reported as an Error with the
   message, and the message is at the control when the dialog opens again (rule 4).
9. A file added after the press fails first: the press ends, refused. Intended now: the file is part of the submission (rule 4).
10. `validate` out of date at the end (refuses exactly one file; two files, press, remove one): every Field runs `validate` again at the sending:
    refused before anything is sent (rule 2).
11. A submit between the end of the upload and React's commit: the upload still "runs" until the hidden input is committed: held (rule 1).
12. `advance` over a copy of the queue: the queue of waiting submissions is gone. The held press is one slot; making the submission empties it
    before the submit is dispatched, so an action that resets synchronously finds nothing to drop or send twice.

The reviewer's rule questions:
- React's own reset: drops the press, reported (rule 6).
- A replaced file in an optional field: the new one is waited for and sent.
- A file uploaded at the press and removed while another FileUpload uploads: not sent; if that empties a `required` field, refused at the sending.
- `validate` that counts files while two upload: not judged at the press for that FileUpload, judged at the sending (rule 1).
- A failure in a dismissed dialog that stays mounted: reported (rule 4).
- A `formNoValidate` button ("Save draft"): the press is held without validation, and made without validation, as the platform does for that
  submitter. A failed upload still ends the held press (rule 4): the user pressed for a record with that file. With no press held, such a button
  sends the form without the failed file, which is what `formnovalidate` means; the failed item is on the screen.
- IME: an open composition holds the submission back however long (rule 2). Row: compositionstart, upload ends, 3 s, compositionend: sent then.


## 2027-01-03, later: the held press withdrawn

- rev-381-form's H2: `<fieldset disabled={pending}>` makes a held press send an empty, unvalidated record. The CHANGELOG entry of 2026-12-31
  ("a Tabs in a form hides its panels with the `hidden` attribute") had withdrawn an earlier delayed submission for the same four reasons; I had
  not read it. Its lesson: the data is read in the submit event.
- `probes-381/snapshot-two-cases.browser.test.tsx`: run in a checkout of dev/381 at 4e83ef10 (the built snapshot model), copied to
  `packages/ui/src/probe381e/`, `FUNSTACK_BROWSERS=chromium,firefox pnpm exec vitest run --project browser src/probe381e`. Both pass in both
  engines: fieldset and submit button disabled while pending send `title=one&files=id-a&intent=publish`; another record shown during the wait
  sends A's fields to A's action. WebKit not run.
- The lead's idea (take the data again at each edit of the user) was judged on paper only: see the message to the lead of that time.

## 3.6.2 as rewritten (fields of the last press, files live): what changed for the cases above

The 16 cases and the answers to the 12 findings above were written for the held press. Under the rule now:
- Cases 1, 3, 4, 7, 9, 13, 15, 16 and findings 1 to 4, 8 to 12: the same result. The reason is now "the files are taken from the lists when
  ready and judged then" (rules 1 to 3, 6).
- Cases 5 and 6 (typing): no rule. A field edited during the wait is not sent with this press (rule 2).
- Case 8 (Save draft, then Publish): one submission, Publish's, by replacement (rule 5). If Publish is refused by the browser, the draft is sent.
- Case 10: the reset button withdraws; `form.reset()` from code detaches, and the submission is sent (rules 7, 8). Nothing is reported for it.
- Case 11 (unmount): sent; the files are judged at the end on the filled data, not at the unmount (rule 8).
- Case 12: a FileUpload that unmounts alone keeps its list for the submission, uploads go on (rule 8). This is the opposite of the held press.
- Case 14 and findings 5, 6: a `formaction` submitter is refused while files are not ready; the message ends with readiness and does not touch
  a waiting submission (rule 9).
- Finding 7 (React's reset after a `formaction` submission): detached and sent (rule 8).
- New rows: `<fieldset disabled={pending}>` and a disabled submit button (fields, file and intent sent); another record shown during the wait
  (A's fields to A's action); press for A, switch without `key`, press for B (B replaces A: the stated loss); edit during the wait without a
  press (not sent, form not reset after the success); press, add c after the files were taken, press with the same fields (not a repeat: c is
  sent); a `removeAction` running when the files are taken; a FileUpload with an empty list at the press and a file added later, among kept ids
  of the same name (its place).

