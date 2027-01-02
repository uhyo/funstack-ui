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
