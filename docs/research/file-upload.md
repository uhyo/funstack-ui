# File upload: platform state and prior art (#381)

Date: 2027-01-02. Input to `design/components/file-upload.md`.

Engines: Playwright 1.66.0 builds, Chromium 160.0.8195.19, Firefox 162.0, WebKit 27.2 (Linux). React 19.3.1.
Compat data: `@mdn/browser-compat-data` 8.1.14 (2026-12-17); current stable there is Chrome 159, Firefox 162, Safari 27.3.

Probes and their raw output: `memo/architect/probes-381/` (`platform.mjs`, `platform-output.txt`, `activity.test.tsx`,
`activity-output.txt`).

Each claim below is marked **measured** (a probe in a real browser, or in jsdom for React), **data** (compat data or a
specification page), or **read** (source code). What was not checked is in the last section.

## 1. The native file input

| Claim | Chromium | Firefox | WebKit | How |
| --- | --- | --- | --- | --- |
| `input.files = dataTransfer.files` replaces the selection | yes | yes | yes | measured |
| That write fires `input` or `change` | no | no | no | measured |
| `new FormData(form)` has the written files | yes | yes | yes | measured |
| `validity.valueMissing` of a `required` input follows the write (also an empty list) | yes | yes | yes | measured |
| `form.reset()` empties the input | yes | yes | yes | measured |
| A click on a `<label>` around a visually hidden input opens the picker | yes | yes | yes | measured |
| A click on a `<label for>` of an input with the `hidden` attribute opens it | yes | yes | yes | measured |
| Enter on the focused input opens it (and does not submit the form) | yes | yes | yes | measured |
| Space on the focused input opens it | yes | yes | yes | measured |
| Tab reaches a visually hidden input, with `:focus-visible` | yes | yes | yes | measured |
| `preventDefault()` on the input's `click` keeps the picker closed (pointer and Enter) | yes | yes | yes | measured |
| A button's `input.click()` opens the picker of a `hidden` input | yes | yes | yes | measured |
| A button's `input.showPicker()` opens the picker of a `hidden` input | yes | yes | **no** | measured |
| A real pick fires `change`; a second pick replaces the first | yes | yes | yes | measured (Playwright's file chooser) |

Consequences for the design:

- The library can keep the native input as the one holder of the files, and add, remove and filter by writing
  `input.files`. Form data, `required` and reset then need no code of the library's.
- A `<label>` around a visually hidden input is a trigger that works with no script, by pointer and by keyboard.
- `showPicker()` is not needed, and fails for a hidden input in WebKit.

`capture` (data): supported on Android and iOS only; desktop engines ignore the attribute. `webkitdirectory` (data): all
three desktop engines, Chrome for Android 132, Safari on iOS 18.4. The `cancel` event of a closed picker (data): Chrome
113, Firefox 91, Safari 16.4.

## 2. Drop

| Claim | Result | How |
| --- | --- | --- |
| `DataTransferItem.webkitGetAsEntry` exists | all three | measured (feature check) |
| `getAsFileSystemHandle`, `showOpenFilePicker` | Chromium only | measured (feature check) |
| A real drop of two files on an element: `dataTransfer.files` has both, with name, size and type | Chromium | measured (CDP `Input.dispatchDragEvent`) |
| A real drop of a folder: `dataTransfer.files` has one entry for it (`size` 4096, `type` `""`); `webkitGetAsEntry()` says it is a directory; `createReader()` walks it to every depth, dot files included | Chromium | measured (same) |
| A real drop on a visible native file input sets its files and fires `change` | Chromium | measured (same) |
| A script-made `DragEvent` with a `DataTransfer` reaches a `drop` listener with its files | all three | measured |
| `webkitGetAsEntry()` on an item of a script-made `DataTransfer` | `null` in Chromium, an entry in Firefox and WebKit | measured |

- A folder's entry in `files` is useless as a file. A drop area must read the entries, or it uploads a 4096-byte
  nothing. So folders are walked, and `.DS_Store` came along in the probe: the design leaves out the system's own files.
- During a drag the page does not get the files: at most a MIME type per item, which is `""` for a type the browser
  does not know (read: react-dropzone's source accepts an empty type during a drag for that reason). Its "will be
  rejected" state during a drag is a known source of wrong styling. The design has no such state.

## 3. Paste

A picture written to the clipboard and pasted with the keyboard into a focused text input (measured, all three):
`clipboardData.files` has one `image.png`, and `types` is `["Files"]` (WebKit: `["Files", "image/png"]`). The `paste`
event's target is the focused element. So a paste reaches a drop area only when the focus is inside it.

## 4. Upload progress and cancel

| Claim | Result | How |
| --- | --- | --- |
| `fetch` has an upload progress API | no engine; no `FetchObserver` or `FetchMonitor` global | measured (feature check), data |
| The proposal for one (pull request `1843` of the Fetch standard) | open, not merged; its shape was still being changed in November 2026 | read (its page, 2027-01-02) |
| Request streams (`duplex: "half"`) as a way to count bytes | Chrome 105, Firefox 162, not Safari (data; the usual feature check passed in all three Playwright builds, WebKit 27.2 included). They count what `fetch` has read, not what was sent | data; Jake Archibald, "Fetch streams are great, but not for measuring upload/download progress", 2025-09-15 |
| `xhr.upload` `progress` events during an 8 MB upload to a slow local server | 5 (Chromium), 7 (Firefox), 1028 (WebKit); `lengthComputable`, last one 100% | measured |
| `fetch` with an aborted `signal` rejects with `AbortError` during the upload | all three | measured |
| `xhr.abort()` fires `abort` during the upload | all three | measured |

- Progress today means `XMLHttpRequest`. The design's `reportProgress` does not care which client calls it.
- WebKit's event rate is why the library applies progress at most once per frame.

## 5. React

| Claim | Result | How |
| --- | --- | --- |
| In a passive effect's cleanup, the component's element is still connected when an `<Activity>` hides it | yes | measured (jsdom) |
| The same, when the component unmounts | disconnected | measured (jsdom) |
| A Suspense boundary that shows its fallback again runs the passive cleanup | no (layout cleanup only) | measured (jsdom) |
| StrictMode's extra cleanup sees a connected element | yes | measured (jsdom) |
| A `File` argument of a Server Function call is sent (as a form data entry) | yes | read (`react-server-dom` 19.3.1 client, the reply encoder's `Blob` branch) |
| Every transition waits while an async action is pending | yes | conventions 2.3 item 5 (measured there) |

So an upload must not be a React async transition (it would hold the app's transitions for minutes), and "abort when
unmounted, go on when hidden" can be told apart in an effect cleanup.

## 6. Prior art

| Library | What it has | What its users struggle with, or what is missing |
| --- | --- | --- |
| React Aria Components 1.23 | `FileTrigger` (a `display: none` input; any pressable child calls `input.click()`; empties `input.value` before each open so that the same file can be picked twice). `DropZone` (a `div` with a visually hidden button inside, which makes the zone focusable and takes a keyboard paste; `getDropOperation`, `onDrop` with items) | No list, no limits, no upload. The app writes everything after `onSelect` and `onDrop`, twice. |
| Ark UI (Zag) | `Root`, `Dropzone`, `Trigger`, `HiddenInput`, `ItemGroup`, `Item`, `ItemPreview`, `ItemName`, `ItemSizeText`, `ItemDeleteTrigger`, `ClearTrigger`. `accept`, `maxFiles` (default 1), `maxFileSize`, `minFileSize`, `validate`, `transformFiles`, `directory`, `capture`, `preventDocumentDrop` (default on), `acceptedFiles` and `rejectedFiles` with error codes, `translations` | No upload state: progress, cancel and retry are the app's. Paste is a method the app wires to its own `paste` handler. A Trigger inside the Dropzone opens the picker twice unless `disableClick` is set. `maxFiles` defaults to 1 and counts every file of a folder. |
| Base UI | No file component | |
| react-dropzone | One hook: `getRootProps`, `getInputProps`, accepted and rejected files | `accept` against MIME types: `.heic` and `.md` have `type` `""` in Chromium, `.csv` is `text/plain` on macOS and `application/vnd.ms-excel` on Windows. `isDragReject` is wrong for types the browser hides during a drag. The zone opens the picker on click, so controls inside it need `noClick`. |
| Uppy, FilePond | Whole upload clients: queues, chunks, resuming, remote sources, editors. Uppy's XHR plugin runs 5 uploads at once by default | Not headless parts. They are what `uploadAction` wraps. |

What the design takes: Ark's page-wide cancel of a missed drop; React Aria's split of trigger and zone; extensions
beside MIME types from react-dropzone's lesson. What it adds that none has: the upload as an action with its state in
the list, and one rule for a form.

## 7. Not checked

- A screen reader. What each reads on a file input inside a label, and whether `ariaNotify()` on it is spoken.
  The WebKit build used has no `ariaNotify` (compat data says Safari 27 has it).
- A real drag from the desktop in Firefox and WebKit (Playwright has none there), and a folder in them.
- That a missed drop opens the file. It is the documented behaviour; the CDP drag did not navigate the headless
  page, with or without a cancelling listener, so the probe shows nothing either way.
- A phone: `capture`, the system chooser, a paste there.
- Whether the browser fires `change` when the user picks exactly the files that the library has written into the
  input. Playwright's chooser dispatches the event itself.
- Safari itself (the WebKit build is Linux, 27.2), and a request stream actually sent.
- Where focus is after the picker closes.
- Clipboards with text and a picture together (a spreadsheet's). The paste rule for them is from reading, not a
  probe.
- A `File` through a real Server Function call.

Verdict: **adopt** the native file input as the holder of the files (written through `DataTransfer`), a label as the
trigger, entry reading for folders, and `XMLHttpRequest` for progress in the docs; **not yet** `fetch` progress, request
streams, `showOpenFilePicker` and `getAsFileSystemHandle`.
