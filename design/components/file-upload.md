# FileUpload

Status: **accepted** (#381; decided by the user on 2027-01-02). Not implemented yet. How the six questions were
answered is in `design/CHANGELOG.md`.

Inputs: `docs/vision.md`, `design/conventions.md` (2.3 to 2.5, 2.7, 3.6, 11), `design/components/field-form.md`,
`design/components/tag-group.md`, `design/components/progress.md` 4, `design/components/toast.md`,
`docs/research/file-upload.md` (the platform in the three engines, prior art, what was measured).

What it is: the user chooses files (a button, a drop, a paste), sees them in a list at once, and the
files reach the server in one of two ways. Without `uploadAction` they are the value of a native
`<input type="file">` and go with the form. With `uploadAction` each file is uploaded at once, with
progress, cancel and retry, and the form submits what the uploads returned.

A "section N" below is a section of this document.

## 1. Anatomy

The smallest use, files sent with the form:

```tsx
import { FileUpload } from "@funstack/ui/file-upload";

<FileUpload.Root name="attachments" multiple>
  <FileUpload.Trigger>Attach files</FileUpload.Trigger>
  <FileUpload.List>
    {({ items }) =>
      items.map((item) => (
        <FileUpload.Item key={item.id} item={item}>
          {item.file.name}
          <FileUpload.Remove aria-label={`Remove ${item.file.name}`}>×</FileUpload.Remove>
        </FileUpload.Item>
      ))
    }
  </FileUpload.List>
</FileUpload.Root>
```

Uploaded at once, with a drop area, in a Form:

```tsx
<Form.Root action={createTicket}>
  <Field.Root name="attachments">
    <Field.Label>Attachments</Field.Label>
    <FileUpload.Root
      multiple
      accept="image/*,.pdf"
      maxSize={10_000_000}
      uploadAction={async (file, { signal, reportProgress }) => {
        const { id } = await uploadAttachment(file, { signal, onProgress: reportProgress });
        return id; // the form submits this
      }}
    >
      <FileUpload.DropZone className="drop">
        <FileUpload.Trigger>Choose files</FileUpload.Trigger> or drop them here
      </FileUpload.DropZone>
      <FileUpload.List>
        {({ items }) =>
          items.map((item) => (
            <FileUpload.Item key={item.id} item={item}>
              <FileUpload.Image />
              {item.file.name}
              {item.status === "uploading" && (
                <Progress.Root value={item.progress} max={1} aria-label={`Uploading ${item.file.name}`}>
                  <Progress.Track><Progress.Indicator /></Progress.Track>
                </Progress.Root>
              )}
              {item.status === "failed" && <span>{item.message ?? "Not uploaded"}</span>}
              <FileUpload.Retry>Try again</FileUpload.Retry>
              <FileUpload.Remove aria-label={`Remove ${item.file.name}`}>×</FileUpload.Remove>
            </FileUpload.Item>
          ))
        }
      </FileUpload.List>
    </FileUpload.Root>
    <Field.Error />
  </Field.Root>
  <Form.Submit>Create</Form.Submit>
</Form.Root>
```

| Part | Element | Notes |
| --- | --- | --- |
| `Root` | none | Owns the items, the limits, `uploadAction`, `removeAction`. With `uploadAction` and `name` it renders one `<input type="hidden">` per uploaded file, before its children (conventions 1.1, the third exception). A file that waits or uploads has its hidden input too, disabled and empty: nothing is posted for it, and it marks the place of its value in the data of a submission that waits (field-form.md 3.6.2 rule 2). A Root with no file has a place too. |
| `Trigger` | `label` | Contains the visually hidden native `<input type="file">`, which is the focusable, labelled form control (the `Slider.Thumb` exception of conventions 1.1: `ref` to the label, `inputRef` to the input). **Required, one per Root** (development error otherwise). Must stay a `<label>`. `data-disabled`, `data-readonly`, `data-pending`, `data-invalid`. |
| `DropZone` | `div` | The area that takes a drop and a paste (sections 3, 4). No role, not focusable. `data-dragging`, `data-droptarget`, `data-disabled`, and `data-pending` while a dropped folder is being read (section 3). Optional. |
| `List` | `ul` | `children` is a function of `{ items }`, as `Toast.Viewport`'s. Must stay a `<ul>` or `<ol>`. `data-empty`, `data-pending`. |
| `Item` | `li` | Takes `item`. `children` may be a function of the item. `data-status`, `data-pending`. Renders nothing while its removal is optimistic (section 6). |
| `Remove` | `button` | Inside an Item. Removes the file; cancels its upload if one runs. Needs a name (development warning), as `TagGroup.Remove`. |
| `Retry` | `button` | Inside an Item. Rendered only while the item is `"failed"`. Uploads the file again. |
| `Image` | `img` | Inside an Item. A preview of an image file (section 9). Renders nothing for another type. |

Why this shape:

- **One component, two ways to the server.** Choosing, the list, the limits and the Field rules are the same. The
  presence of `uploadAction` is the only switch, as an action prop's presence decides a dispatch's path everywhere
  (conventions 2.3).
- **The library holds the list.** Only the page has the `File` objects, and an upload in flight has no place in the
  app's data yet. So this is not TagGroup's model (the consumer's list). The parts share TagGroup's internals: the
  focus repair and the removal announcement (`tag-group.md` 10 does the same for Combobox's chips).
- **The Trigger is a label around a real file input**, not a button that calls `input.click()`. It works before
  hydration, by pointer and by keyboard, and assistive technology meets the platform's own control. Measured in the
  three engines: a click on the label, Enter and Space on the hidden input open the picker.
- **No `Label`, `Empty`, name or size parts.** `Field.Label` names the input (its `for`; a click on it opens the
  picker, which is the platform's behaviour). The list's function has `items` for an empty state. Name and size are
  `item.file.name` and `item.file.size`.
- **A `DropZone` needs a `Trigger`** in the same Root. So a drop always has an equal way without dragging (WCAG 2.5.7)
  and without a pointer.

## 2. Props and types

```ts
export type FileUploadStatus = "selected" | "waiting" | "uploading" | "uploaded" | "failed";

export interface FileUploadItem {
  /** The library's key for this file. */
  readonly id: string;
  readonly file: File;
  /** The path inside a dropped folder ("photos/2026/a.jpg"), else "". */
  readonly path: string;
  /** Without `uploadAction`: always "selected". */
  readonly status: FileUploadStatus;
  /** "waiting" or "uploading". */
  readonly pending: boolean;
  /** 0 to 1 while uploading and the action has reported; else `null`. */
  readonly progress: number | null;
  /** The string `uploadAction` returned, once "uploaded". */
  readonly value: string | undefined;
  /** The message of `details.keepDraft(message)`, while "failed". */
  readonly message: string | undefined;
}

export interface FileUploadRefusal {
  readonly name: string;
  readonly size: number;
  readonly type: string;
  readonly reason: "accept" | "maxSize" | "maxFiles" | "multiple" | "folder" | "emptyFolder" | "unreadable";
}

export interface FileUploadUploadDetails extends ActionDetails {
  /** "activate": a pick, a drop, a paste, a retry. "platform": a file found in the input at hydration. */
  readonly reason: ChangeReason;
}
/** What `uploadAction`'s details have besides (virtual, as `event`; conventions 2.2). */
export interface FileUploadUploadControls {
  /** Aborted when the user removes the file, replaces it, resets the form, or the Root unmounts. */
  readonly signal: AbortSignal;
  /** Report bytes sent. `total` defaults to `file.size`. */
  readonly reportProgress: (loaded: number, total?: number) => void;
}

export interface FileUploadRemoveDetails extends ActionDetails {}

export type FileUploadAnnouncement =
  | { readonly type: "added"; readonly files: readonly File[] }
  | { readonly type: "refused"; readonly refused: readonly FileUploadRefusal[] }
  | { readonly type: "removed"; readonly files: readonly File[] }
  | { readonly type: "uploaded"; readonly uploaded: number; readonly failed: number };

export interface FileUploadRootState {
  readonly items: readonly FileUploadItem[];
  /** The files the last add refused (section 5). */
  readonly refused: readonly FileUploadRefusal[];
  /** An upload or a removal is in flight, or a dropped folder is being read. */
  readonly pending: boolean;
  readonly disabled: boolean;
  readonly readOnly: boolean;
  readonly required: boolean;
  readonly invalid: boolean;
}

export interface FileUploadRootProps {
  /** Uploads one file. Awaited, outside any transition (section 6). A string it returns is the file's form value. */
  uploadAction?: Action<
    [file: File, details: FileUploadUploadDetails & FileUploadUploadControls & Rejectable & DraftKeepable]
  >;
  /** The user removed a file that is uploaded. As `TagGroup.Root removeAction` (section 6). */
  removeAction?: Action<[item: FileUploadItem, details: FileUploadRemoveDetails & Rejectable]>;
  name?: string;
  form?: string;
  multiple?: boolean;
  /** The native `accept` syntax. Also checked by the library, for every way in (section 5). */
  accept?: string;
  /** Bytes, per file. */
  maxSize?: number;
  /** Only with `multiple`. */
  maxFiles?: number;
  /** The native attribute: on a phone, the camera opens at once. */
  capture?: "user" | "environment";
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /** What a screen reader is told (section 11). `null` announces nothing. */
  announce?: (event: FileUploadAnnouncement, state: FileUploadRootState) => string | null;
  children?: StateValue<ReactNode, FileUploadRootState>;
}
```

Each prop and why it is not a default:

| Prop | Why the app must say it |
| --- | --- |
| `uploadAction`, `removeAction` | The app's own requests. |
| `name`, `form`, `required`, `disabled`, `readOnly` | As on every form control; inherited from a Field. |
| `multiple` | One file or several is what the field means. The default is the platform's: one. |
| `accept`, `maxSize`, `maxFiles` | The server's limits. No default can guess them. |
| `capture` | Whether the camera is the only source is the app's intent. |
| `announce` | Localisation (conventions 11). |

There is no `value`, `defaultValue` or `valueChangeAction`, and no `on*` handler (section 13). There is no prop for:
adding or replacing, duplicates, drop on or off, folders, paste, the number of uploads at once, retry, what unmount does,
previews. Each has one behaviour, below.

## 3. Choosing files

| Way | Rule |
| --- | --- |
| The picker | A click on the Trigger, or Enter or Space on its input. The browser's own. |
| A drop | On the `DropZone`. Files only: a drag of text or a link is not touched. |
| A folder in a drop | Its files are added, at any depth, in the order the browser lists them, with `item.path`. `.DS_Store`, `Thumbs.db` and `desktop.ini` are left out. Without `multiple` a folder is refused. |
| A paste | While the focus is inside the `DropZone`, and the clipboard has files and either no `text/plain` or one that is only the files' names (files copied in a file manager). So a screenshot pasted into a text area inside the zone is added, and text copied from a spreadsheet (text and a picture of it) stays text. |
| The phone's camera | `accept="image/*"` makes the system's chooser offer it. `capture` opens it at once. |

- **With `multiple`, every way adds** to the list, at the end, in the order given. The native input replaces its
  selection at each pick; a list the user builds from two folders must not.
- **Without `multiple`, the new file replaces the one there.** Its upload is cancelled. `removeAction` is not called
  for a replaced file.
- **The same file twice is two items.** The browser gives no path, and two pasted screenshots are both `image.png`.
- **The input always holds the files of the list.** After each change the library writes `input.files` (a
  `DataTransfer`'s list). So the form data, `required` and what a screen reader reads on the input ("3 files") are
  the platform's own. Measured in the three engines: the write works, fires no event, and `FormData`,
  `validity.valueMissing` and a form reset follow it.
- **What is written is a copy of each file** (`new File([file], file.name, { type, lastModified })`; no bytes are
  copied). A browser compares a pick with the input's files by path, and fires `cancel`, not `change`, when they are
  equal. A copy has no path, so the same file can be picked again. `item.file`, and what `uploadAction` gets, is the
  file the user gave.
- **While a drag with files is over the page**, every `DropZone` has `data-dragging`, and the one under the pointer
  `data-droptarget`. There is no "will be refused" state during the drag: the browser does not show the files before the drop.
- **A drop that misses.** A file dropped elsewhere on a page makes the browser open it, and the page is gone. While a
  `DropZone` is mounted, the library cancels a drop of files that nothing else on the page took (another handler that
  called `preventDefault()`, a native file input), and the pointer shows that a drop does nothing there.
- **A drag that began on this page is ignored**: a picture of the page dragged by accident carries a file (the Image
  part's too), and its drop would add a copy. A `dragstart` that a listener cancelled began none. A source that left
  the page fires no `dragend`, so the next movement of the pointer ends that drag.
- **The focus decides for a paste** whose event is not in a zone: Firefox fires `paste` where the caret is, which is
  the `<body>` while a button or the Trigger's input has the focus.
- `disabled` and `readOnly`: nothing is added by any way. The zone takes no drop and has no `data-dragging`; a miss
  is still cancelled. A folder that is still being read at a reset, an unmount or `disabled` adds nothing.
- **While a dropped folder is being read**, `state.pending` is true and every `DropZone` of the Root has
  `data-pending`: a large folder takes time, nothing is in the list yet, and a submission waits for it (section 7).
  When the read ends the files are added, or the folder is refused (section 5).
- **The app can veto.** The library listens on the window, after the app: a drop or a paste whose event the app's own
  `onDrop` or `onPaste` on the `DropZone` cancelled (`preventDefault()`) is not taken.

## 4. Keyboard and pointer

Nothing beyond the platform. Tab reaches the Trigger's input, then each item's buttons. Enter and Space open the
picker. No arrow keys between items, no Delete key (as TagGroup). The `DropZone` is not a Tab stop. A click on the
`DropZone` outside the Trigger does nothing: an app that wants the whole area to open the picker makes the Trigger
fill it with CSS.

## 5. Refused files

A file is refused when it does not pass `accept` (`"accept"`), is larger than `maxSize` (`"maxSize"`), would exceed
`maxFiles` (`"maxFiles"`: the first ones that fit are added), comes with others where one is allowed (`"multiple"`:
none is added), or is a folder where one file is allowed (`"folder"`). A dropped folder is refused when it holds no
file (`"emptyFolder"`; the files that section 3 leaves out do not count) or cannot be read (`"unreadable"`: the
browser reported an error for it or for something inside it; nothing of that folder is added). For these two the
refusal has the folder's name, `size` 0 and `type` `""`. A read that a reset, an unmount or `disabled` interrupted
is no refusal.

- **A refused file is not added.** The others of the same pick or drop are.
- **One reason per file, the first that applies.** With `multiple`: `"accept"`, `"maxSize"`, then `"maxFiles"` for
  what passed. Without it, several things at once: every file is `"multiple"` (also one that fails `accept`) and a
  folder is `"folder"`; one file alone: `"accept"`, then `"maxSize"`.
- **`accept` is the platform's syntax and rule**: an extension token matches the name's end, a MIME token
  (`image/*`, `application/pdf`) matches `file.type`. A file whose type the browser does not know has `type` `""` and
  passes no MIME token (`.heic` on Windows, `.md`): list the extension too. The picker filters by the same
  attribute; a drop and a paste are only checked here.
- **The refusals of the last add are `state.refused`**, until the user next adds or removes a file, or the form is
  reset.
- **In a Field they are the field's error**, as a refusal message (`field-form.md` 2.1): shown by `Field.Error`, not a
  constraint, so they never block a submission. The text is `announce`'s for `"refused"` (section 11): one string
  for the eye and the ear.
- **The default text names the files and the reason.** It is the Field's visible error, and a count alone tells the
  user neither which file nor what to do.
  - One file: `"big.mov was not added: larger than 10 MB"`.
  - Several: the count, then one clause per reason, in the order of this section, joined by `"; "`:
    `"2 files were not added: a.jpg and b.jpg are larger than 10 MB"`,
    `"3 files were not added: a.jpg and b.jpg are larger than 10 MB; run.exe is not of an accepted type"`.
  - A clause names at most two files, then the rest as a number: `"90 files were not added: a.jpg, b.jpg and 88 more
    are larger than 10 MB"`. The name is `file.name`, without the path.
  - The clauses: `"accept"`: is / are not of an accepted type. `"maxSize"`: is / are larger than `maxSize`, written
    as the item sizes are. `"maxFiles"`: is / are over the limit of `maxFiles` files. `"multiple"`: the whole text is
    `"3 files were not added: only one file can be added"`. `"folder"`: is a folder / are folders. `"emptyFolder"`:
    is an empty folder / are empty folders. `"unreadable"`: could not be read.
  - English, as every built-in string (conventions 11); another language is the `announce` function, which gets the
    refusals with their reasons.
- **They are announced** at the add. An `announce` that returns `null` for `"refused"` also leaves the Field without
  this error: the app shows `state.refused` itself.
- Outside a Field the app renders `state.refused` itself (the Root's `children` function). A FileUpload with limits
  belongs in a Field.
- A check that needs the file's content (the size of a picture) is the upload's: `uploadAction` refuses with
  `details.keepDraft(message)`. Without `uploadAction` it is the Field's `validate`, which reads
  `formData.getAll(name)`.

## 6. The upload

Only with `uploadAction`. Each file is one call: `uploadAction(file, details)`.

**Before, during, after.** A chosen file is in the list in the commit of the pick: `"waiting"`, or `"uploading"` at
once when fewer than three run. `"uploaded"` when the action resolved; `"failed"` when it did not. Items stay in the
list until the user removes them or the form is reset.

1. **Three uploads run at once**, in list order. The others wait. A waiting file is uploaded with the `uploadAction`
   of the moment it was chosen (conventions 2.5 rule 4). Whether a Root has `uploadAction` is fixed at its mount
   (development error on a change).
2. **It is not a React transition.** React holds every transition in the app while an async action is pending
   (conventions 2.3 item 5). An upload can take minutes. So the action is called in the event, outside any
   transition, and the list is urgent state, as the Toast queue is (conventions 2.6). An upload is not counted as
   "something pending" (conventions 2.3.1), because it holds nothing. Everything else of an action is kept: it is
   awaited, it has pending state, it can be refused, and its errors take the route of conventions 2.4.
3. **Progress.** `details.reportProgress(loaded, total)` sets `item.progress`. Until the first report it is `null`,
   which is Progress's indeterminate value. The library writes it urgently and at most once per frame, so the app
   cannot get the lane wrong (`progress.md` 4.2). `fetch` cannot report upload progress in any engine; an action that
   wants it uses `XMLHttpRequest` (the docs have the function). Measured: `xhr.upload` progress events in the three
   engines, from 4 to over 1000 per upload.
4. **Cancel.** `details.signal` aborts when the user removes the file or replaces it, at a form reset, and when the
   Root unmounts (section 8 has the one exception). The item leaves at once. Whatever the action does after that is dropped and not reported: a result, an
   `AbortError`, and any other rejection (a wrapper of `XMLHttpRequest` rejects with its own error). An `AbortError`
   of an upload that was not cancelled keeps the file and is not reported (conventions 2.4).
5. **How it ends** (the table of conventions 2.4.2, with a file where the text is):

   | The action | The item | Reported |
   | --- | --- | --- |
   | resolves | `"uploaded"`; a returned string is its `value` | no |
   | throws or rejects | `"failed"`, kept | yes (conventions 2.4) |
   | calls `details.keepDraft(message?)` | `"failed"`, kept, with `item.message` | no |
   | calls `details.reject()` | removed | no |

   A failed upload keeps the file, as a failed save keeps typed text: choosing it again costs the user more than a
   press.
6. **Retry.** A press on `Retry` calls the action of that moment again with the same file. Focus moves to the item's
   `Remove`, because the `Retry` button is gone. The library never retries by itself.
7. **The returned string** is the one return value the library reads here (the second after a Form's result,
   conventions 2.7). A Server Function can be passed directly: React sends a `File` argument. It gets no `signal`
   and no `reportProgress` (they are virtual, as `event` is), so the bar stays indeterminate and a cancel only drops
   the result.
8. **Removing.** `Remove` on a waiting or uploading item cancels it. On a failed or selected one it drops it. On an
   uploaded one with `removeAction`: the item is hidden at once, the action runs in the Root's transition, and a
   rejection shows it again, in its place, exactly as `tag-group.md` 3. While the action runs the file is in no
   count: not in `state.items` or the List's `items`, not in `maxFiles`, the input, `required` or the hidden inputs.
   When it resolves the item is dropped. Without `removeAction` it is dropped at once; what stays on the
   server is the app's to clean.
9. **Order.** The hidden inputs are in list order, not in the order the uploads ended.
10. **Another client** (chunks, resuming, a storage service's own library) is wrapped in the action: start it,
    forward its progress to `reportProgress`, stop it on `signal`, resolve with its id. A client that can resume does
    so when `Retry` calls it with the same `File`.

## 7. In a form

| | Without `uploadAction` | With `uploadAction` |
| --- | --- | --- |
| What has `name` | the file input | the hidden inputs, one per uploaded file with a string value |
| The form receives | the files | the strings |
| Before hydration | works: pick, keys, submit | section 10 |
| Progress of the sending | none: the form is `pending` | per file |

- **`required`** is the input's own attribute in both cases, since the input holds the files. The message is the
  browser's.
- **A failed upload blocks a submission.** The form cannot send what the user chose. The message is the control's own
  constraint (`ownMessage`, `field-form.md` 7.1): `"Remove the files that were not uploaded, or try again."`, a
  fallback that a Field replaces through `Field.Error`. Outside a Field the library writes it into the input's custom
  validity itself, as Combobox does.
- **A submit while files are not ready.** Files are not ready while an upload waits or runs, and while a dropped
  folder is still being read (with or without `uploadAction`: what the folder holds is not known yet). In a
  `Form.Root` the submission waits, and the full rule is `field-form.md` 3.6.2. In
  short: the fields, the submitter and the action are those of the press, as for every submission, so a form that
  disables its fields while `pending` loses nothing. The Form is `pending` from the press, and the wait holds nothing
  in React. When every file is ready, the Form takes each FileUpload's entries from its list: a file added or
  replaced meanwhile is waited for and sent, a file removed is not sent. The files are judged then: a `required`
  field left empty, or a `validate` that refuses, ends the submission as a refused attempt. If an upload failed,
  nothing is sent: the error shows and focus moves to the Trigger's input. A field edited during the wait is not
  sent with this press; a press during the wait replaces the waiting one, so there is one record. The reset button
  withdraws the submission; any other reset and an unmount do not, and it is sent when the uploads have ended. In a plain `<form>` nothing
  can wait: the submit is refused with `"Wait until the files are ready."`. That message is a constraint only while
  files are not ready, inside a Field or not: it is gone when the last upload or read has ended, and the next submit
  is not blocked by it.
- **A submit before React has rendered the newest files or results** (an upload has just ended, a folder has just been
  read) renders them first, in the `submit` event before the form's own listeners (a plain `flushSync`, conventions
  5.5), so the form's data has them. If that shows a message that the browser had not judged (a failed upload), the
  submit is refused as the browser would. Where React cannot render then (a submit made from an effect), the files
  are not ready, and the rule above holds.
- **`ExclusiveActions`** (conventions 2.5.2): no part of a FileUpload is a member. An upload does not disable a
  page's buttons, and a running member does not stop an upload.
- **Reset** (a reset button, `autoReset` after a success): every item leaves and running uploads are cancelled.
  `removeAction` is not called: after a success the files belong to the record. A file added while the submission runs counts as an
  edit, so that form is not reset (`field-form.md` 3.2).
- **Server errors** (`Form.Root errors`) are the Field's, as for every control. The next add or removal is the edit
  that dismisses one.
- **`disabled`**: the input is disabled and so are the hidden inputs; nothing is submitted. Uploads that run go on.
  **`readOnly`** (conventions 3.6.1): the files are submitted, nothing can be added or removed, the picker does not
  open (the input's click is cancelled; measured in the three engines), and `Remove` and `Retry` are disabled.
- **In a Field** the Trigger's input registers as the control, labelable, and is the validity element. `validate`
  gets `""` for files and the first string with `uploadAction`; a rule about the files reads `formData.getAll(name)`.
  An add or a removal that fired no event is told to the Field (`useFieldValueChange`).
- The upload action has no `details.valid`: it is not a value action.

## 8. Unmount, a hidden Activity, a dialog that closes

**Uploads live as long as the Root's state.**

- **Hidden** (an `<Activity>`, a panel of Tabs, a `keepMounted` popup): they go on. The list is there, with the
  results, when the Root is shown again. Nothing is announced meanwhile.
- **Unmounted** (a route left, a dialog that unmounts its content): they are cancelled through `signal`. Nothing could
  show or submit the result. Also when an Activity hides the Root at the time of the unmount.
- **Except the uploads that a submission waits for** (`field-form.md` 3.6.2 rule 8): the uploads go on after the unmount,
  and the form is sent with them. An app whose dialog can close during an upload puts an `ActionErrorProvider` around the dialog. One that fails then is reported (conventions 2.4), since no list can show it.
- The test is the cleanup of an insertion effect, which runs at the unmount only. A passive effect's has run at the hide
  already, and does not run again when a hidden Root unmounts. The work is done a microtask later: an `abort` listener
  of the app may set state, which React does not allow in that cleanup.
- Leaving the page is not the library's: an app that warns looks for `[data-pending]`.

## 9. Previews

`FileUpload.Image` renders `<img alt="">` for a file whose `type` starts with `image/`. The library makes the object
URL when the first Image of an item mounts and revokes it when the item leaves the list or the Root unmounts. The image
is unmounted when it fails to load (a type the browser cannot draw), so whatever the app puts under it shows, as
`Avatar.Fallback` does. The picture is decoded at full size; smaller thumbnails are not in v1.

## 10. Server rendering and before hydration

- Server HTML: the Trigger with its input, the `DropZone`, an empty List.
- Before hydration the Trigger works; the `DropZone` and the list do not. Files chosen then are in the input and are
  adopted as items at hydration (`reason: "platform"`). With `uploadAction` their uploads start then.
- **With `uploadAction`, the input has the `name` in the server HTML** and loses it to the hidden inputs after
  hydration (in the commit after the hydration render, so nothing mismatches). So a form posted before hydration carries the files themselves, and the form's action
  accepts both: `typeof entry === "string" ? entry : await store(entry)`.
- Gap, stated: before hydration the user sees no list, since the input is visually hidden.

## 11. Accessibility

| Part | Attributes |
| --- | --- |
| Trigger's input | The native file input. Named by the Trigger's text and, in a Field, by `Field.Label`. `aria-describedby`, `aria-invalid` from the Field. |
| List | The `<ul>`'s own. The app may name it (`aria-label`). |
| Remove, Retry | `type="button"`; the app's name |
| DropZone | none |

- **Focus after a removal** (conventions 17.5): the `Remove` of the next item, else of the previous one, else the
  Trigger's input. Only when the removed item held the focus.
- **Announcements**, through `ariaNotify()` on the Trigger's input, one string per event:

  | `event.type` | When | Default |
  | --- | --- | --- |
  | `"added"` | files were added | `"report.pdf added"`, `"3 files added"` |
  | `"refused"` | files were refused | `"big.mov was not added: larger than 10 MB"`, `"2 files were not added: a.jpg and b.jpg are larger than 10 MB"` (section 5) |
  | `"removed"` | the user removed a file | `"report.pdf removed"` |
  | `"uploaded"` | the last running upload has ended | `"3 files uploaded"`, `"2 files uploaded, 1 not uploaded"` |

  `state` is the state after the event (conventions 11). One add with both kinds is two strings, `"added"` then `"refused"`. Files adopted at
  hydration are announced as added. `"uploaded"` counts the uploads that ended since the last time none ran; a
  cancelled one and one that ended by `details.reject()` are in neither number, and nothing is said for two zeros.

  Progress is not announced. A `Progress.Root` in the item has the value for a user who goes to it. One summary at the
  end replaces a message per file.
- The app shows a failure as text in the item (`item.message`, or its own words), not by colour alone.

## 12. Staying clear of other parts

| Part | Relation |
| --- | --- |
| Progress | The app renders `Progress.Root value={item.progress}` in an item. No progress part here. |
| TagGroup | Not used in the markup. Same focus and removal rules, shared internally. A list of files the server already has is a TagGroup (section 14). |
| Toast | Not used. A thrown upload error reaches the app's `ActionErrorProvider`, which may show a toast. |
| Button | The Trigger is a label, so it is not a `Button`. `Remove` and `Retry` are plain buttons of this component, as `TagGroup.Remove`. |
| `Field.Control type="file"` | Stays the plain native input, for an app that wants nothing more. |

No part has a `transition` prop, as no item of a collection has one (conventions 17.8).

## 13. Not in v1

- Chunked and resumable uploads, pause, speed and time left: another client's, through `uploadAction` (section 6).
- Editing, cropping or shrinking a picture; thumbnails.
- **Files the record already has**, as items of this list (a `defaultValue` of described files). For now the app lists
  them itself (section 14). **Open, to look at again** after the component has been tried in a real edit form:
  `required` and `maxFiles` do not count such files, and there are two lists.
- A controlled list, and adding a file from a script.
- Picking a folder with the button (`webkitdirectory`): one input cannot offer files and folders.
- A second Trigger (a "take a photo" button beside "choose files").
- Reordering the files.
- Files from a URL or another service.
- A network client. The library ships none; the docs have the function for progress (section 14).
- One request for many files with progress: that is the form's own submission, without progress.

## 14. Docs page

The page shows, in this order: the smallest use (section 1); upload at once with progress, cancel and retry; the
function for progress with `XMLHttpRequest` (about 15 lines, with `signal` and `reportProgress`); a drop area with a
paste; a Form that waits; `announce` in another language; another client wrapped in `uploadAction`; and an edit form.
The Form example says three things in words: the record has the fields as they were at the press and the files as they
are when the uploads end; a form that is used for several records needs a `key`, or a press for the next record
replaces one that still waits; and an app whose dialog can close during an upload puts an `ActionErrorProvider`
around the dialog.

**An edit form with files the record already has.** The library has no prop for them in v1. The app lists them itself,
in a TagGroup with its own hidden inputs, above the FileUpload and under the same `name`:

```tsx
function Attachments({ saved }: { saved: readonly { id: string; name: string }[] }) {
  const [kept, setKept] = useState(saved);
  return (
    <Field.Root name="attachments" required={kept.length === 0}>
      <Field.Label>Attachments</Field.Label>
      <TagGroup.Root removeAction={(id) => setKept((files) => files.filter((file) => file.id !== id))}>
        <TagGroup.List aria-label="Attached files">
          {kept.map((file) => (
            <TagGroup.Tag key={file.id} value={file.id}>
              {file.name}
              <input type="hidden" name="attachments" value={file.id} />
              <TagGroup.Remove aria-label={`Remove ${file.name}`}>×</TagGroup.Remove>
            </TagGroup.Tag>
          ))}
        </TagGroup.List>
      </TagGroup.Root>
      <FileUpload.Root multiple maxFiles={5 - kept.length} uploadAction={uploadAttachment}>
        <FileUpload.Trigger>Add files</FileUpload.Trigger>
        <FileUpload.List>{/* as in section 1 */}</FileUpload.List>
      </FileUpload.Root>
      <Field.Error />
    </Field.Root>
  );
}
```

The page says with it:

- The form's action gets the kept ids and then the new ones, under one name. The record's files are that list.
- Removing a kept file deletes nothing until the form is saved: `removeAction` only changes the app's state.
- The FileUpload does not know the kept files. So the app passes what is left of the limit (`maxFiles`), and
  `required` only while none is kept.
- A reset of the form empties the FileUpload; the app puts `kept` back itself (an `onReset` on the form, or a `key`).
- There are two lists, and a screen reader hears two. One list of both kinds is not possible with these parts. That
  is why this is looked at again (section 13).

## 15. To verify at implementation

- A screen reader: what it reads on the file input inside the label, and that `ariaNotify()` on it is spoken.
- A real drag from the desktop in Firefox and WebKit, a folder there, and that the page-wide cancel keeps a missed
  drop from opening the file.
- That a copy written into the input makes a second pick of the same file fire `change` (Chromium through CDP; the
  other engines by hand), and that a file manager's copy comes with `text/plain` of the names only.
- Whether the app's own `useFormStatus` can be pending during the run that follows a wait (`field-form.md` 3.6.2 rule
  4 promises nothing for it).
- Where focus is after the picker closes.
- A phone: `capture`, the system's chooser, a paste.
