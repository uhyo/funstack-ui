# #381 FileUpload: build notes

Design: `design/components/file-upload.md`, `design/components/field-form.md` 3.6.2.

## Where things are

- `packages/ui/src/file-upload/`: `use-file-list.ts` (the list, the three lanes, cancel, unmount),
  `file-rules.ts` (limits), `dropped-files.ts` (folders), `page-drag.ts` (one set of page listeners for all zones, paste).
- `internal/form/submission-wait.ts` is all that Form and FileUpload share, so an app without uploads
  does not load the FileUpload. `form/use-waiting-submissions.ts` is the Form's side.

## Sizes (esbuild, minified / gzip bytes, React external), before -> after the waiting submission

| Entry | Before | After |
| --- | --- | --- |
| Form | 29872 / 12083 | 32121 / 13001 |
| Form + Field | 55028 / 20546 | 57237 / 21439 |
| FileUpload alone | | 51275 / 19690 |
| Form + Field + FileUpload | | 88213 / 32611 |

## Findings

- Chromium fires `cancel`, not `change`, when the picked files equal the input's by path. A copy of the
  `File` has no path, so the input holds copies.
- Firefox ignores `clipboardData` in the `ClipboardEvent` init: tests define the property on the event.
- jsdom has no `DataTransfer`, `DragEvent`, `ClipboardEvent` or `URL.createObjectURL`.
- jsdom's `requestAnimationFrame` never ran in the shared jsdom project of CI, and the test hung and took the
  files after it with it: the progress test mocks it. Passing alone does not show that; run the whole suite.
- A tree with a pending action in a hidden `<Activity>` must not be unmounted in a test before the action ends
  (React's `_retryCache` error, see #331).

## Not checked by a machine

Screen readers; desktop drags in Firefox and WebKit; focus after the picker closes; a phone (`capture`);
a paste from the macOS Finder; the same file picked twice in Firefox and WebKit.
