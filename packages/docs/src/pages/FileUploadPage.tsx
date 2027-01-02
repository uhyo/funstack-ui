import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { FileUploadBasic } from "../examples/FileUploadBasic.js";
import { FileUploadEdit } from "../examples/FileUploadEdit.js";
import { FileUploadGallery } from "../examples/FileUploadGallery.js";
import { FileUploadTicket } from "../examples/FileUploadTicket.js";
import { functionProps, renderProp, stylingProps } from "./shared-props.js";

export function FileUploadPage() {
  return (
    <DocPage
      title="FileUpload"
      description="Choose files with a button, a drop or a paste, and see them in a list. They go with the form, or an uploadAction uploads each one at once, with progress, cancel and retry, and the form waits for the uploads."
    >
      <p className="page-intro">
        With a FileUpload, the user chooses files with a button, drops them on an area or pastes
        them, and sees them in a list. Under it is the browser's own{" "}
        <code>{'<input type="file">'}</code>.
      </p>
      <p>The files reach your server in one of two ways:</p>
      <ul>
        <li>
          <strong>With the form.</strong> Without an <code>uploadAction</code>, the files are the
          value of the field, as those of a native file input.
        </li>
        <li>
          <strong>At once.</strong> With an <code>uploadAction</code>, each file is uploaded as soon
          as it is chosen. The form then submits what the uploads returned, such as ids.
        </li>
      </ul>

      <Example file="FileUploadBasic.tsx" css="file-upload.css">
        <FileUploadBasic />
      </Example>

      <Callout title="FileUpload or a plain file input">
        <p>
          For one file without a list, a drop area or progress,{" "}
          <code>{'<Field.Control type="file" />'}</code> is enough.
        </p>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { FileUpload } from "@funstack/ui/file-upload";

<FileUpload.Root
  name="attachments"
  multiple
  uploadAction={async (file, { signal, reportProgress }) => {
    const { id } = await uploadAttachment(file, { signal, onProgress: reportProgress });
    return id; // the form submits this
  }}
>
  <FileUpload.DropZone>                                          {/* div, optional */}
    <FileUpload.Trigger>Choose files</FileUpload.Trigger>        {/* label with the input inside */}
  </FileUpload.DropZone>
  <FileUpload.List aria-label="Files">                           {/* ul */}
    {({ items }) =>
      items.map((item) => (
        <FileUpload.Item key={item.id} item={item}>              {/* li */}
          <FileUpload.Image />                                   {/* img, only for pictures */}
          {item.file.name}
          <FileUpload.Retry>Try again</FileUpload.Retry>         {/* button, only after a failure */}
          <FileUpload.Remove aria-label={\`Remove \${item.file.name}\`}>×</FileUpload.Remove> {/* button */}
        </FileUpload.Item>
      ))
    }
  </FileUpload.List>
</FileUpload.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Root holds the list of files.</strong> It renders no element of its own, except
          hidden inputs for the uploads.
        </li>
        <li>
          <strong>Trigger is a label around the file input</strong>, and a press on it opens the
          browser's file picker. Every Root needs one Trigger, also while files are in the list,
          because the input holds them. To take it out of sight, hide it with CSS. To show the
          focus, style <code>:has(:focus-visible)</code>, because the input inside has the focus.
        </li>
        <li>
          <strong>DropZone takes drops and pastes.</strong> A click on it does nothing. If the whole
          area should open the picker, make the Trigger as large as the area with CSS.
        </li>
        <li>
          <strong>List calls its function with the files.</strong> Name, size and type are in{" "}
          <code>item.file</code>, the browser's <code>File</code>. For a text in an empty list, test{" "}
          <code>items.length</code> in the function of the Root.
        </li>
        <li>
          <strong>Remove needs a name</strong>, such as an <code>aria-label</code> with the name of
          the file. Without one, a warning is logged in development.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4 id="choosing">Choosing files</h4>
      <ul>
        <li>
          <strong>
            With <code>multiple</code>, every pick adds to the list.
          </strong>{" "}
          A native input replaces its files at each pick. Without <code>multiple</code>, a new file
          replaces the one that is there.
        </li>
        <li>
          <strong>The same file chosen twice is two items.</strong> The browser does not say where a
          file comes from, so two files of the same name can be different files.
        </li>
        <li>
          <strong>A dropped folder adds the files in it</strong>, at any depth. The path in the
          folder is in <code>item.path</code>. Files that the system puts there, such as{" "}
          <code>.DS_Store</code>, are left out. Without <code>multiple</code>, a folder is refused.
        </li>
        <li>
          <strong>A paste works while the focus is in the DropZone.</strong> For example, a
          screenshot pasted into a text field in the zone is added. Cells copied from a spreadsheet
          are pasted as text, although they come with a picture.
        </li>
        <li>
          <strong>A drop that misses does nothing.</strong> Without the library, the browser would
          open the file in place of your page. This holds while a DropZone is on the page.
        </li>
        <li>
          <strong>To keep a drop or a paste for yourself</strong>, call{" "}
          <code>event.preventDefault()</code> in an <code>onDrop</code> or <code>onPaste</code> of
          the DropZone.
        </li>
      </ul>

      <h4 id="limits">Limits</h4>
      <p>
        A file that does not fit <code>accept</code>, <code>maxSize</code> or <code>maxFiles</code>{" "}
        is refused. It is not added, and the other files of the same pick or drop are.
      </p>
      <ul>
        <li>
          <strong>In a Field, the refusal is the error of the field</strong>, until the user adds or
          removes a file. It does not block the form. Without a Field, show{" "}
          <code>state.refused</code> yourself.
        </li>
        <li>
          <strong>
            List extensions in <code>accept</code> too
          </strong>
          , as in <code>{'accept="image/*,.heic"'}</code>. The browser does not know the type of
          every file.
        </li>
        <li>
          <strong>Check again on the server.</strong> The type of a file comes from its name, and
          before hydration nothing is checked.
        </li>
      </ul>
      <p>
        For a rule about the content of a file, such as the size of a picture, call{" "}
        <code>details.keepDraft(message)</code> in the <code>uploadAction</code>. Without an{" "}
        <code>uploadAction</code>, use the <a href="/components/field#custom-rules">validate</a> of
        the Field, and read the files with <code>formData.getAll(name)</code>.
      </p>

      <h4 id="uploading">Uploading at once</h4>
      <Example file="FileUploadGallery.tsx" css="file-upload.css">
        <FileUploadGallery />
      </Example>
      <p>
        The <code>uploadAction</code> is called once for each file. Three uploads run at a time, and
        the other files wait. Unlike other <a href="/concepts/action-props">actions</a>, an upload
        does not run in a transition, because a long upload would hold back every transition of your
        app.
      </p>
      <p>What happens when it settles depends on the result:</p>
      <ul>
        <li>
          <strong>It resolved.</strong> The item is <code>"uploaded"</code>. If the result is a
          string, the form submits it.
        </li>
        <li>
          <strong>It rejected.</strong> The item is <code>"failed"</code> and stays, and the error
          goes to the <a href="/concepts/action-errors">ActionErrorProvider</a>. The Retry button
          calls your action again with the same file.
        </li>
        <li>
          <strong>
            It called <code>details.keepDraft(message)</code>.
          </strong>{" "}
          The item is <code>"failed"</code>, and your message is in <code>item.message</code>. The
          error is not reported. Use this for a failure that the user should read at the file.
        </li>
        <li>
          <strong>
            It called <code>details.reject()</code>.
          </strong>{" "}
          The file leaves the list.
        </li>
      </ul>
      <p>
        When the user removes a file that is uploading, <code>details.signal</code> is aborted.
        Whatever your action does after that is ignored. Pass the signal to your request, or the
        file is still sent. To delete a file from the server that is uploaded already, pass a{" "}
        <code>removeAction</code>.
      </p>
      <p>
        A Server Function can be the <code>uploadAction</code> itself. It gets no{" "}
        <code>signal</code> and no <code>reportProgress</code>, so there is no progress, and a
        removed file is still sent.
      </p>

      <h4 id="progress">Progress</h4>
      <p>
        Call <code>details.reportProgress(loaded, total)</code>, and show <code>item.progress</code>{" "}
        in a <a href="/components/progress">Progress</a> with <code>{"max={1}"}</code>. It is{" "}
        <code>null</code> until the first report, which a Progress shows as "unknown".
      </p>
      <p>
        <code>fetch</code> cannot report the progress of an upload in any browser. Use{" "}
        <code>XMLHttpRequest</code>, for example with this function:
      </p>
      <CodeBlock language="typescript">{`import type { FileUploadUploadControls } from "@funstack/ui/file-upload";

export function uploadFile(
  file: File,
  { signal, reportProgress }: FileUploadUploadControls,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/uploads");
    request.responseType = "json";
    request.upload.onprogress = (event) => reportProgress(event.loaded, event.total);
    request.onerror = () => reject(new Error("The upload failed."));
    request.onload = () => {
      const id = request.response?.id; // null if the answer is not JSON, as from a login page
      if (request.status < 300 && typeof id === "string") resolve(id);
      else reject(new Error(\`The upload failed (\${request.status}).\`));
    };
    signal.addEventListener("abort", () => request.abort());
    const body = new FormData();
    body.append("file", file);
    request.send(body);
  });
}

// <FileUpload.Root uploadAction={uploadFile}>`}</CodeBlock>

      <h4 id="other-clients">Another upload client</h4>
      <p>
        For uploads in parts, or uploads that continue after a lost connection, wrap the client that
        you use. Start it, pass its progress on, stop it when the signal is aborted, and resolve
        with the id. For example, with <code>tus-js-client</code>:
      </p>
      <CodeBlock>{`<FileUpload.Root
  uploadAction={(file, { signal, reportProgress }) =>
    new Promise((resolve, reject) => {
      const upload = new tus.Upload(file, {
        endpoint: "/files",
        metadata: { filename: file.name },
        onProgress: (sent) => reportProgress(sent),
        onError: reject,
        onSuccess: () => resolve(upload.url),
      });
      signal.addEventListener("abort", () => void upload.abort());
      upload.start();
    })
  }
>`}</CodeBlock>

      <h4 id="unmount">Leaving the page or the tab</h4>
      <ul>
        <li>
          <strong>In a hidden panel of a Tabs, uploads go on.</strong> The list has their results
          when the user comes back. The same holds for an <code>{"<Activity>"}</code> and a{" "}
          <code>keepMounted</code> popup.
        </li>
        <li>
          <strong>When the FileUpload is unmounted, its uploads are cancelled</strong>, for example
          because the user leaves the route. The exception is a form that the user has submitted
          already: it is still sent, <a href="#waiting">as described below</a>.
        </li>
      </ul>

      <h4 id="previews">Previews</h4>
      <p>
        <code>FileUpload.Image</code> shows a file whose type starts with <code>image/</code>. For
        other files, and for a picture that the browser cannot show, it renders nothing. Put an icon
        under it for those.
      </p>
      <p>
        The picture comes from a <code>blob:</code> URL. If your page has a{" "}
        <a href="/concepts/content-security-policy">Content Security Policy</a> with{" "}
        <code>img-src</code>, add <code>blob:</code> to it.
      </p>

      <h3 id="forms">Forms</h3>
      <Example file="FileUploadTicket.tsx" css="file-upload.css">
        <FileUploadTicket />
      </Example>
      <p>
        In a <a href="/components/field">Field</a>, the name, <code>required</code>,{" "}
        <code>disabled</code> and <code>readOnly</code> can come from the Field, and the limits and
        failures show in its <code>Field.Error</code>. What the form gets depends on{" "}
        <code>uploadAction</code>:
      </p>
      <Table
        head={["", "Without an uploadAction", "With an uploadAction"]}
        rows={[
          [
            "`formData.getAll(name)`",
            "The files.",
            "The strings that the uploads returned, in the order of the list.",
          ],
          [
            "Progress",
            "None. The form is pending while it sends the files.",
            "`item.progress` of each file.",
          ],
          ["`validate` of the Field", 'Gets `""`.', "Gets the first string."],
        ]}
      />

      <h4 id="waiting">Submitting while files are uploading</h4>
      <p>
        A <code>Form.Root</code> and a <code>Dialog.Form</code> wait for the uploads. The form is
        pending from the submit, and your action is called with the returned strings when the
        uploads have ended. The other fields have the values of the submit.
      </p>
      <ul>
        <li>
          <strong>If an upload fails, the form is not sent.</strong> The field shows an error, and
          the focus moves to the file input. A file that failed blocks the form until the user
          removes it or uploads it again.
        </li>
        <li>
          <strong>A file that the user removes meanwhile is not sent</strong>, and a file that they
          add is not part of this submission. A second submit with the added file is a submission of
          its own.
        </li>
        <li>
          <strong>A reset withdraws the submission.</strong>
        </li>
        <li>
          <strong>Closing the dialog does not.</strong> If the form is unmounted after the submit,
          its uploads go on and it is sent. A failure is then reported to the{" "}
          <a href="/concepts/action-errors">ActionErrorProvider</a>.
        </li>
      </ul>
      <p>
        In a plain <code>{"<form>"}</code>, a submit is refused with "Wait until the files are
        uploaded." while an upload runs. The same holds for a submit button with its own{" "}
        <code>formAction</code> in a <code>Form.Root</code>. To change that text, or the one after a
        failure, use a <a href="/components/field">Field.Error</a> with a function.
      </p>

      <h4 id="edit-form">An edit form with files that the record has</h4>
      <p>
        A FileUpload has only the files that the user adds. List the files that the record has
        yourself, in a <a href="/components/tag-group">TagGroup</a> with a hidden input for each
        file. Give those inputs the same <code>name</code>:
      </p>
      <Example file="FileUploadEdit.tsx" css="file-upload.css">
        <FileUploadEdit />
      </Example>
      <ul>
        <li>
          <strong>The form's action gets all files that the record should have</strong>: the ids of
          the kept files, and then those of the new ones.
        </li>
        <li>
          <strong>Nothing is deleted until the user saves.</strong> The <code>removeAction</code> of
          the TagGroup changes only your state.
        </li>
        <li>
          <strong>The limits are yours to adjust.</strong> Pass what is left as{" "}
          <code>maxFiles</code>, and <code>required</code> only while no file is kept.
        </li>
        <li>
          <strong>A reset empties the FileUpload only.</strong> Put the kept files back in an{" "}
          <code>onReset</code> of the form.
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <h4>
        <code>FileUpload.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "uploadAction",
            type: "Action<[file: File, details: FileUploadUploadDetails & FileUploadUploadControls & Rejectable & DraftKeepable]>",
            description:
              "Uploads one file, as soon as the user has chosen it. Return a string, such as an id, and the form submits it. Without this prop, the files go with the form. `details` has `signal`, `reportProgress(loaded, total)`, `keepDraft(message)` and `reject()`. See [Uploading at once](#uploading). Pass it always or never: it cannot be added or removed later.",
          },
          {
            name: "removeAction",
            type: "Action<[item: FileUploadItem, details: FileUploadRemoveDetails & Rejectable]>",
            description:
              "Runs in a transition when the user removes a file that is uploaded. Delete it from the server here. The file disappears at once. If the action rejects, it shows again. Not called for a file that a new one replaces, nor when the form is reset.",
          },
          {
            name: "name",
            type: "string",
            default: "the Field's",
            description: "The name of the files, or of the returned strings, in the form data.",
          },
          {
            name: "form",
            type: "string",
            description:
              "The `id` of the form that the files belong to, if it is not the one around them.",
          },
          {
            name: "multiple",
            type: "boolean",
            default: "false",
            description:
              "Allows several files, and each pick adds to the list. Without it, a new file replaces the one that is there.",
          },
          {
            name: "accept",
            type: "string",
            description:
              'The types of files, as in the native attribute: `"image/*,.pdf"`. It also holds for drops and pastes.',
          },
          { name: "maxSize", type: "number", description: "The largest size of a file, in bytes." },
          {
            name: "maxFiles",
            type: "number",
            description: "The largest number of files. Only with `multiple`.",
          },
          {
            name: "capture",
            type: '"user" | "environment"',
            description:
              "On a phone, opens the camera at once, as the native attribute does. The user cannot choose a picture that they have.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description: "The form needs at least one file. The message is the browser's.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Nothing can be added or removed, and the form gets nothing. Uploads that are running go on.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description: "Nothing can be added or removed. The form gets the files.",
          },
          {
            name: "announce",
            type: "(event: FileUploadAnnouncement, state: FileUploadRootState) => string | null",
            default: "in English",
            description:
              'Returns the text that a screen reader hears after an event. The text for `"refused"` is the error of the Field too. `null` announces nothing. See [Texts in your language](#announcements).',
          },
          ...functionProps("FileUploadRootState", "The parts, or a function of the state.").filter(
            (row) => row.name === "children",
          ),
        ]}
      />
      <PartFacts
        state={
          '`FileUploadRootState` is `{ items, refused, pending, disabled, readOnly, required, invalid }`. `refused` has the files that the last pick, drop or paste brought and that were not added, each with `{ name, size, type, reason }`. The `reason` is `"accept"`, `"maxSize"`, `"maxFiles"`, `"multiple"` or `"folder"`. `pending` is `true` while an upload or a removal runs.'
        }
        owned={"none: the Root renders no element (no `ref`, `className`, `style` or `render`)."}
      />

      <h4 id="file-upload-item-type">
        <code>FileUploadItem</code>
      </h4>
      <p>A file of the list, in the state of the Root and of the List:</p>
      <Table
        head={["Field", "Type", "Meaning"]}
        rows={[
          ["`id`", "`string`", "The key of the item, made by the library."],
          ["`file`", "`File`", "The browser's file, with `name`, `size` and `type`."],
          [
            "`path`",
            "`string`",
            'The path in a dropped folder, such as `"photos/2026/a.jpg"`, or else `""`.',
          ],
          [
            "`status`",
            '`"selected" | "waiting" | "uploading" | "uploaded" | "failed"`',
            'Without an `uploadAction`, always `"selected"`.',
          ],
          ["`pending`", "`boolean`", "The file waits for its upload, or is uploading."],
          [
            "`progress`",
            "`number | null`",
            "From `0` to `1` while the file is uploading and your action has reported. Otherwise `null`.",
          ],
          ["`value`", "`string | undefined`", "The string that the `uploadAction` returned."],
          [
            "`message`",
            "`string | undefined`",
            "The message of `details.keepDraft(message)`, after that failure.",
          ],
        ]}
      />

      <h4>
        <code>FileUpload.Trigger</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "inputRef",
            type: "Ref<HTMLInputElement>",
            description: "The file input. The `ref` is the label.",
          },
          ...functionProps(
            "FileUploadTriggerState",
            "The text of the button, or a function of the state. It names the input.",
          ),
          renderProp("label", "FileUploadTriggerState", "Keep a `<label>`."),
        ]}
      />
      <PartFacts
        state={"`FileUploadTriggerState` is `{ pending, disabled, readOnly, invalid }`."}
        owned={"`htmlFor`, `data-pending`, `data-disabled`, `data-readonly`, `data-invalid`."}
        note={
          "`aria-label`, `aria-labelledby`, `aria-describedby` and `autoFocus` go to the input. Give a Trigger that has only an icon an `aria-label`."
        }
      />

      <h4>
        <code>FileUpload.DropZone</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "FileUploadDropZoneState",
            "Usually the Trigger and a hint, or a function of the state.",
          ),
          renderProp("div", "FileUploadDropZoneState"),
        ]}
      />
      <PartFacts
        state={
          "`FileUploadDropZoneState` is `{ dragging, dropTarget, disabled, readOnly }`. `dragging` is `true` while the user drags files over the page, and `dropTarget` while they are over this zone."
        }
        owned={"`data-dragging`, `data-droptarget`, `data-disabled`, `data-readonly`."}
      />

      <h4>
        <code>FileUpload.List</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("FileUploadListState", "A function that renders an Item for each file."),
          renderProp("ul", "FileUploadListState", "Keep a `<ul>` or an `<ol>`."),
        ]}
      />
      <PartFacts
        state={"`FileUploadListState` is `{ items, empty, pending }`."}
        owned={"`data-empty`, `data-pending`."}
      />

      <h4>
        <code>FileUpload.Item</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "item",
            type: "FileUploadItem",
            description: "Required. The item that the function of the List got.",
          },
          ...functionProps("FileUploadItem", "What shows the file, or a function of the item."),
          renderProp("li", "FileUploadItem", "Keep an `<li>`."),
        ]}
      />
      <PartFacts
        state={"The [item](#file-upload-item-type) itself."}
        owned={"`data-status`, `data-pending`."}
      />

      <h4>
        <code>FileUpload.Remove</code> and <code>FileUpload.Retry</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "Natively disabled. It also is when the Root is `disabled` or `readOnly`.",
          },
          ...functionProps("FileUploadRemoveState", "Text or an icon."),
          renderProp("button", "FileUploadRemoveState", "Keep a `<button>`."),
        ]}
      />
      <PartFacts
        state={"`FileUploadRemoveState` and `FileUploadRetryState` are `{ disabled }`."}
        owned={
          '`type="button"`, `disabled` (`aria-disabled` for a link or component `render`), `onClick`, `data-disabled`.'
        }
        note={"Retry renders nothing unless its file has failed."}
      />

      <h4>
        <code>FileUpload.Image</code>
      </h4>
      <PropsTable
        rows={[
          ...stylingProps("FileUploadItem"),
          renderProp("img", "FileUploadItem", "Keep an `<img>`, and pass the `ref` on."),
        ]}
      />
      <PartFacts
        state={"The [item](#file-upload-item-type)."}
        owned={'`src`, `alt` (always `""`, because the item has the name of the file).'}
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-dragging`", "DropZone", "Files are dragged over the page."],
          ["`data-droptarget`", "DropZone", "The files are over this zone."],
          [
            "`data-status`",
            "Item",
            '`"selected"`, `"waiting"`, `"uploading"`, `"uploaded"` or `"failed"`.',
          ],
          ["`data-pending`", "Trigger, List", "An upload or a removal is running."],
          ["`data-pending`", "Item", "This file waits for its upload, or is uploading."],
          ["`data-empty`", "List", "There is no file."],
          ["`data-disabled`", "Trigger, DropZone, Remove, Retry", "Disabled."],
          ["`data-readonly`", "Trigger, DropZone", "Read-only."],
          ["`data-invalid`", "Trigger", "The Field around it shows an error."],
        ]}
      />
      <CodeBlock language="css">{`.trigger:has(:focus-visible) { outline: 2px solid; }   /* the input inside has the focus */
.zone[data-dragging] { border-color: blue; }
.zone[data-droptarget] { background: lightblue; }
.file[data-status="failed"] { border-color: red; }`}</CodeBlock>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          ["Tab / Shift+Tab", "Moves to the file input, and then to the buttons of each file."],
          ["Enter, Space on the Trigger", "Opens the browser's file picker."],
          ["Enter, Space on a Remove or Retry", "Removes the file, or uploads it again."],
          ["Ctrl+V or ⌘V in the DropZone", "Adds the files of the clipboard."],
        ]}
      />
      <ul>
        <li>
          <strong>A screen reader meets the native file input.</strong> Its name is the text of the
          Trigger, after the <code>Field.Label</code> if there is one.
        </li>
        <li>
          <strong>After a removal</strong>, the focus moves to the Remove of the next file, or else
          of the previous one, or else to the file input. If the focus was elsewhere, it does not
          move.
        </li>
        <li>
          <strong>Say in words that an upload failed</strong>, as in the examples. A colour alone
          does not reach every user.
        </li>
      </ul>
      <h4 id="announcements">Texts in your language</h4>
      <p>
        A screen reader hears when files are added, refused or removed, and once when the last
        upload has ended. Progress is not announced. The texts are English, and{" "}
        <code>announce</code> replaces them:
      </p>
      <CodeBlock>{`<FileUpload.Root
  announce={(event) => {
    switch (event.type) {
      case "added":
        return \`\${event.files.length}件のファイルを追加しました\`;
      case "removed":
        return \`\${event.files[0].name}を削除しました\`;
      case "refused": // also the error of the Field
        return \`\${event.refused.map((file) => file.name).join("、")}は追加できません\`;
      case "uploaded":
        return event.failed === 0
          ? \`\${event.uploaded}件をアップロードしました\`
          : \`\${event.failed}件をアップロードできませんでした\`;
    }
  }}
>`}</CodeBlock>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-file-upload` and `fsui-file-upload-remove`, for a removal with a `removeAction`. No part has a `transition` prop. Use the types in a map on your own `<ViewTransition>`. Adding a file and uploading it start no view transition."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "A chosen file is in the list at once. The Trigger and the List have `data-pending` while an upload or a removal runs, and each Item while its own upload does. A file with a `removeAction` is hidden before the action has settled."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "Nothing in a FileUpload suspends. Uploads hold no transition, so the rest of your app navigates and loads content while they run."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "The file input has the files of the list, and the form reads them from it. The list itself is state of the Root. You cannot control it, or add a file to it from your code."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The Trigger works: the user can choose files, and a submit sends them. The list does not show them yet, and the DropZone takes no drop. After hydration, the files are in the list, and with an `uploadAction` their uploads start."
        }
      >
        <p>
          A form that is submitted before hydration sends the files themselves, also with an{" "}
          <code>uploadAction</code>. So let the action of the form accept both:
        </p>
        <CodeBlock>{`const ids = await Promise.all(
  formData
    .getAll("attachments")
    .map((entry) => (typeof entry === "string" ? entry : store(entry))),
);`}</CodeBlock>
      </BehaviourSection>

      <h3 id="testing">Testing</h3>
      <p>
        With Testing Library, choose files with <code>user.upload(input, files)</code> of
        user-event. In Playwright, use <code>setInputFiles</code>. Find the input by the text of the
        Trigger.
      </p>
      <p>
        jsdom has no <code>DataTransfer</code>, so the library cannot write the list into the input
        there. Without an <code>uploadAction</code>, the form data in jsdom then has the last pick
        only. Use a browser test for a form that sends the files themselves. Previews are not
        rendered in jsdom.
      </p>
    </DocPage>
  );
}
