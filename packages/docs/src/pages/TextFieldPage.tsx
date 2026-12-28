import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { TextFieldNotes } from "../examples/TextFieldNotes.js";
import { TextFieldRename } from "../examples/TextFieldRename.js";
import { ToastNotifications } from "../examples/ToastNotifications.js";
import { ACTION_WAITS, renderProp, stylingProps } from "./shared-props.js";

export function TextFieldPage() {
  return (
    <DocPage
      title="TextField"
      description="A text field that saves itself: one input (or textarea) whose typed text is a draft, committed on blur, Enter (an input) or Ctrl+Enter / Cmd+Enter (a textarea) through valueCommitAction with data-pending, kept as an unsaved draft when the save fails, and put back by Escape."
    >
      <p className="page-intro">
        A TextField is a text field that <strong>saves itself</strong>. The user types freely, and
        the text is saved when they leave the field or press Enter. In a textarea, the key is
        Ctrl+Enter or Cmd+Enter.
      </p>
      <p>
        To save, the field calls <code>valueCommitAction</code> with the new text, and has{" "}
        <code>data-pending</code> while the action runs. If the save fails, the field keeps the new
        text as an unsaved draft, or goes back to the saved one if you choose so. Escape puts the
        saved text back.
      </p>
      <p>
        For a text input that does not save itself, use the native element, or{" "}
        <a href="/components/field">Field.Control</a> inside a Field.
      </p>

      {/* This page's toast region, fed by the notes example's failed save. */}
      <ToastNotifications />

      <Example file="TextFieldRename.tsx" css="text-field.css">
        <TextFieldRename />
      </Example>

      <Callout kind="note" title="A save that fails: keep the text, or roll it back">
        <p>Decide what the user sees when a save fails:</p>
        <ul>
          <li>
            <strong>Keep the text</strong>, with <code>details.keepDraft()</code>. A throw keeps it
            too. This is usually the better choice, because the user does not lose what they wrote.
            The text stays on screen, marked with <code>data-unsaved</code>. The commit key tries
            again, and Escape gives up.
          </li>
          <li>
            <strong>Roll it back</strong>, with <code>details.reject()</code>. The field shows the
            saved text again. Use this for text that must not stay.
          </li>
        </ul>
        <p>
          In both cases, also tell the user with a toast (
          <a href="#a-save-that-fails">A save that fails</a>).
        </p>
        <CodeBlock>{`valueCommitAction={async (next, details) => {
  const result = await saveNotes(id, next);
  if (!result.ok) {
    toast({ type: "error", title: "Could not save your notes" });
    details.keepDraft("Not saved. Press Enter to try again.");   // the message: inside a Field
  }
}}`}</CodeBlock>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { TextField } from "@funstack/ui/text-field";

// A document title: saved on blur or Enter. If the save throws, the text stays, unsaved.
<TextField aria-label="Title" defaultValue={doc.title} valueCommitAction={renameDocument} />

// Notes, several lines: saved when the user leaves the field, or presses Ctrl+Enter / Cmd+Enter.
<TextField render={<textarea rows={4} />} aria-label="Notes" defaultValue={notes} valueCommitAction={saveNotes} />

// In a Field: the label, the description and validation are the Field's.
<Field.Root name="displayName" required>
  <Field.Label>Display name</Field.Label>
  <TextField defaultValue={user.displayName} valueCommitAction={saveDisplayName} maxLength={40} />
  <Field.Error />
</Field.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>It is one element.</strong> There is no Root, no Label and no separate view for
          reading. The input is always there, and you can style it to look like text until it is
          used (<a href="#styling">Styling</a>). Name it with a <code>{"<label for>"}</code>, a{" "}
          <code>Field.Label</code> or an <code>aria-label</code>.
        </li>
        <li>
          <strong>It can be</strong> an <code>{"<input>"}</code> of type <code>text</code> (the
          default), <code>tel</code>, <code>url</code>, <code>email</code> or <code>password</code>,
          or a <code>{"<textarea>"}</code>. Any other type logs a warning in development.
        </li>
      </ul>
      <Callout kind="warning" title='type="search" is not supported'>
        <p>
          <code>{'type="search"'}</code> is not supported, because Escape would have two meanings
          there. In a search field, the browser empties the field on Escape, and in a TextField,
          Escape puts the saved text back. For a search box that saves itself, use{" "}
          <code>{'type="text"'}</code> with <code>{'role="searchbox"'}</code>.{" "}
          <code>{'enterKeyHint="search"'}</code> gives it the right on-screen keyboard:
        </p>
        <CodeBlock>{`<TextField type="text" role="searchbox" enterKeyHint="search" aria-label="Saved search" … />`}</CodeBlock>
        <p>
          This field has no clear button of the browser. Render a button next to it if you want one.
          For a search box that does not save itself, use a native{" "}
          <code>{'<input type="search">'}</code> or a <code>Field.Control</code>.
        </p>
      </Callout>

      <h3 id="how-it-works">How it works</h3>
      <h4>Draft and commit</h4>
      <Table
        head={["", "What happens"]}
        rows={[
          [
            "Typing",
            "The typed text is a **draft**: it is on screen but not saved. No action is called. The caret, the selection and undo are the browser's.",
          ],
          [
            "Blur, the commit key",
            'The **commit**: `valueCommitAction(next, { reason: "activate" })` is called, and the field has `data-pending` until it settles. In an `<input>`, the commit key is Enter, which also submits a form around the field, with the same text. In a `<textarea>`, it is Ctrl+Enter or Cmd+Enter, which adds no line and submits no form. An Enter that confirms the input of an IME commits nothing.',
          ],
          [
            "No change",
            "If the draft is equal to the saved text, or to the text that is being saved, nothing is committed. If the field becomes `disabled` or `readOnly`, the draft is dropped.",
          ],
          [
            "Escape",
            "If the text was edited, the field shows the saved text again, or the text that is being saved. No action is called. A Dialog or Popover around the field stays open, and the next Escape closes it.",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>The action is also called for invalid text</strong>, which fails{" "}
          <code>required</code>, <code>pattern</code>, <code>minLength</code> or a Field's{" "}
          <code>validate</code>. <code>details.valid</code> is then <code>false</code>. If your
          action must not save such a text, return early: <code>if (!details.valid) return;</code>.
          See <a href="/components/field#details-valid">details.valid</a>.
        </li>
        <li>
          <strong>Invalid text stays a draft</strong> in an uncontrolled field. The text stays on
          screen with the Field's error and <code>data-unsaved</code>, and the saved text does not
          change. A second blur or Enter without an edit does nothing. When the user corrects the
          text and commits, it is saved as usual. Escape, a form reset, <code>disabled</code> and{" "}
          <code>readOnly</code> drop the draft. If the action calls <code>details.reject()</code>{" "}
          for the invalid text, the field shows the saved text.
        </li>
        <li>
          <strong>In a controlled field, invalid text does not stay by itself.</strong> If your code
          does not adopt it, the field shows the saved text. To keep it, call{" "}
          <code>details.keepDraft()</code>.
        </li>
        <li>
          <strong>
            If a controlled <code>value</code> changes while the user types
          </strong>
          , the draft stays on screen, and Escape shows the new value. Otherwise the new value shows
          at once.
        </li>
        <li>
          <strong>An unmount commits nothing.</strong> The draft is lost.
        </li>
        <li>
          <strong>The text is not trimmed.</strong> To change it before it is saved, use a
          controlled field and set your state to the changed text.
        </li>
      </ul>

      <h4 id="a-save-that-fails">A save that fails</h4>
      <p>
        An uncontrolled field saves the text when the action resolves. A controlled field shows the
        new text when you <a href="/concepts/action-props#adopt">adopt</a> it. After an{" "}
        <code>await</code>, do this inside <code>startTransition</code>.
      </p>
      <p>A failed save never changes the saved text. The action chooses what the field shows:</p>
      <Table
        head={["The action", "The field shows", "data-unsaved", "ActionErrorProvider"]}
        rows={[
          [
            "calls `details.keepDraft()`",
            "the text the user typed, as a kept draft",
            "yes",
            "not called",
          ],
          ["calls `details.reject()`", "the saved text", "no", "not called"],
          [
            "throws or rejects",
            "the text the user typed, as a kept draft",
            "yes",
            "called with the error",
          ],
        ]}
      />
      <ul>
        <li>
          <strong>When the text is kept</strong>, the text on screen does not change, and the caret
          stays where it was. <code>data-pending</code> is replaced by <code>data-unsaved</code>.{" "}
          <code>state.value</code> is the saved text, <code>state.text</code> the kept one, and{" "}
          <code>state.unsaved</code> is <code>true</code>. In a controlled field, do not adopt the
          text.
        </li>
        <li>
          <strong>To try again</strong>, the user presses the commit key, which calls the action
          with the same text. Leaving the field without an edit does not try again, and neither does
          the field itself. After an edit, the next commit works as usual.
        </li>
        <li>
          <strong>To give up</strong>, the user presses Escape, which shows the saved text. A form
          reset, <code>disabled</code> and <code>readOnly</code> also drop the kept text. A change
          of a controlled <code>value</code> does not.
        </li>
        <li>
          <strong>
            <code>keepDraft(message)</code>
          </strong>{" "}
          makes the message the error of the field, if the TextField is inside a Field. It goes away
          when the user edits, tries again or gives up. The form can still be submitted, and the
          focus does not move. Outside a Field, the message is not used.
        </li>
        <li>
          <strong>Show a toast as well.</strong> A save usually fails after the user has left the
          field, and a screen reader does not announce a <code>Field.Error</code> by itself. The
          toast tells the user now, and the message is there when they come back.{" "}
          <code>data-unsaved</code> is only for styling.
        </li>
        <li>
          <strong>Only the latest commit can keep its text</strong>, and only if the user is not
          typing again. Call <code>keepDraft()</code> before the action settles. A later call does
          nothing and logs a warning in development. If an action calls both{" "}
          <code>keepDraft()</code> and <code>reject()</code>, the text is kept, with a warning.
        </li>
        <li>
          <strong>An action that catches its error must call one of the two.</strong> Otherwise it
          resolves, and an uncontrolled field takes the text as saved.
        </li>
        <li>
          <strong>If the user types while the save runs</strong>, the new draft stays on screen. It
          is committed at the next blur or commit key.
        </li>
        <li>
          <strong>A second commit while the first runs</strong> replaces it, and{" "}
          <code>data-pending</code> stays until both have settled. The two requests may reach your
          server in the wrong order. If this matters, abort the first or run them one after the
          other. If nothing should wait for a save, do not return its promise:{" "}
          <code>{"(next) => { void save(next); }"}</code>.
        </li>
      </ul>

      <h3 id="props">Props</h3>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "string",
            description: "Controlled saved text. `undefined` means uncontrolled.",
          },
          {
            name: "defaultValue",
            type: "string",
            default: '""',
            description:
              "Initial saved text in uncontrolled mode. A form reset returns to the latest value of this prop.",
          },
          {
            name: "valueCommitAction",
            type: "ChangeAction<string, TextFieldValueCommitDetails>",
            description:
              "Saves the text. Called when the user leaves the field or presses the commit key after an edit. Also called for a form reset and for a text typed before hydration. Runs in the field's transition, with `data-pending`. If it throws, the text stays on screen, not saved, and the error goes to the [ActionErrorProvider](/concepts/action-errors). `details.keepDraft(message?)` does the same without a report, and `details.reject()` shows the saved text ([A save that fails](#a-save-that-fails)). May be a Server Function. " +
              ACTION_WAITS +
              " The event log has an entry for each commit, [without the text](/concepts/event-log#privacy).",
          },
          {
            name: "name",
            type: "string",
            description:
              "Native `name`. The form submits the text on screen. The default is the Field's.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Native `disabled`. No action is called, and the field is not submitted. The `disabled` of the enclosing `Field.Root` has the same effect.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "Native `readonly`. The user cannot edit, but can focus the field and select the text, and the text is submitted. It is not validated. Renders `data-readonly`. The `readOnly` of the enclosing `Field.Root` has the same effect. A text that the browser restored on a reload is replaced by the saved one.",
          },
          {
            name: "required",
            type: "boolean",
            default: "false",
            description:
              "Native `required`. The `required` of the enclosing Field has the same effect.",
          },
          {
            name: "type",
            type: "string",
            default: '"text" on the default element',
            description:
              '`text`, `tel`, `url`, `email` or `password`. Any other type logs a warning in development. For a search box, use `type="text"` with `role="searchbox"` and `enterKeyHint="search"`. A `render` element keeps its own `type`.',
          },
          {
            name: "placeholder, maxLength, minLength, pattern, autoComplete, inputMode, enterKeyHint, spellCheck, form, id, aria-*",
            type: "native attributes",
            description:
              "Native. The library sets no defaults, so the browser may offer autofill. Inside a Field, the `id` is the Field's.",
          },
          ...stylingProps("TextFieldState"),
          renderProp("input", "TextFieldState"),
        ]}
      />
      <PartFacts
        state={
          "`TextFieldState` is `{ value, text, pending, unsaved, disabled, readOnly, required, invalid }`. `value` is the saved text (optimistic), and `text` is the text on screen. `pending` is `true` while a `valueCommitAction` runs. `unsaved` is `true` while the field shows a text that a commit did not save. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field."
        }
        owned={
          "`value`, `onChange`, `onKeyDown`, `onBlur`, `data-pending`, `data-unsaved`, `data-disabled`, `data-readonly`. Inside a Field also `id`, `name`, `disabled`, `required`, `readOnly`, `aria-invalid`, `aria-describedby` (merged with yours) and `data-invalid`. Other handlers pass through, such as `onInput` and `onFocus`."
        }
        note={
          '`TextFieldValueCommitDetails` is `{ reason, valid, event }`. `reason` is `"activate"` for a commit by the user. It is `"platform"` for a form reset, and for a text typed before hydration, which has no `event`. `valid` is `true` if the field is valid with the committed text. A Server Function receives `{ reason, valid }`. A field without an accessible name logs a warning in development. Name it with a `<label>`, a `Field.Label`, `aria-label` or `aria-labelledby`.'
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-pending`",
            "TextField",
            "A save is running, including the wait for suspended content that it renders.",
          ],
          [
            "`data-unsaved`",
            "TextField",
            "The field shows a text that a commit did not save: the action called `details.keepDraft()`, or the text was invalid. It stays while the user types on. It goes away while a new commit is pending, and when the text is saved or dropped. Only for styling: tell the user in words as well.",
          ],
          ["`data-disabled`", "TextField", "The `disabled` prop, or the Field's."],
          ["`data-readonly`", "TextField", "The `readOnly` prop, or the Field's."],
          ["`data-invalid`", "TextField", "Inside a Field that shows an error; never outside one."],
          [
            "`:focus`, `:read-only`, `:placeholder-shown`, `:user-invalid`",
            "TextField",
            "The browser's own states: being edited, read-only, empty, invalid after an edit.",
          ],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          ["Tab", "an `<input>` or a `<textarea>`", "Reaches the field; leaving it commits."],
          ["Enter", "an `<input>`", "Commits. Inside a form, also submits the form."],
          [
            "Ctrl+Enter / Cmd+Enter",
            "a `<textarea>`",
            "Commits. Adds no line, also when there is nothing to commit. The focus and the caret stay. Submits no form.",
          ],
          ["Enter / Shift+Enter", "a `<textarea>`", "A new line. Nothing is committed."],
          ["Alt+Enter", "a `<textarea>`", "The browser decides. Nothing is committed."],
          [
            "Escape",
            "an `<input>` or a `<textarea>`",
            "If the text was edited, puts the saved text back, and an enclosing Dialog stays open. Otherwise does nothing, and the Dialog closes.",
          ],
          ["Any other key", "an `<input>` or a `<textarea>`", "Native text editing."],
        ]}
      />
      <ul>
        <li>
          <strong>Nothing tells the user that Ctrl+Enter saves a textarea.</strong> Leaving the
          field saves as well, so the key is only a shortcut. If your page relies on it, say so in a
          visible text, and point the field's <code>aria-describedby</code> to it.
        </li>
        <li>
          <strong>The field is a native text field</strong>, with its label and value, and always in
          the Tab order. The library adds no text of its own.
        </li>
        <li>
          <strong>The pending state is only visual</strong> (<code>data-pending</code>). It is not
          announced, and the user can continue to edit.
        </li>
        <li>
          <strong>The browser's undo history is lost</strong> when the field goes back to the saved
          text.
        </li>
      </ul>
      <h4 id="telling-the-user">Telling the user about a save</h4>
      <p>The library announces nothing about a save. Tell the user yourself:</p>
      <ul>
        <li>
          <strong>Saved.</strong> If the page shows a "Saved" mark, make it a status message (
          <code>{'role="status"'}</code>) or a toast.
        </li>
        <li>
          <strong>Failed, rolled back.</strong> The text changes while the user is somewhere else,
          so you need a message. Use a toast, or a text with <code>{'role="alert"'}</code> that the
          field's <code>aria-describedby</code> points to, as in the first example.
        </li>
        <li>
          <strong>Failed, text kept.</strong> Show a text such as "Not saved" with{" "}
          <code>{'role="status"'}</code>. Point the field's <code>aria-describedby</code> to it, so
          that a screen reader reads it again when the user comes back, as in the example below.
        </li>
      </ul>

      <BehaviourSection
        id="transition-types"
        summary={
          "Each commit adds `fsui-text-field` and `fsui-text-field-commit`. A rollback has no type. There is no `transition` prop. To animate content that shows the saved text, such as a heading, wrap it in your own `<ViewTransition>`."
        }
      >
        <CodeBlock language="css">{`::view-transition-old(.doc-title):active-view-transition-type(fsui-text-field-commit) { animation: fade-out .15s; }`}</CodeBlock>
      </BehaviourSection>

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "Typing is urgent. At a commit, the saved text becomes the new one optimistically, so nothing changes on screen and the caret stays. The field has `data-pending` until the save has settled, and is never disabled meanwhile."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "Content that shows the saved text renders in the transition of the commit. If it suspends, the old content stays, and the field keeps `data-pending` until the new content is ready. The function props of the field must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'The focus, the selection and the validity are the browser\'s.\n\nA form reset drops the draft. It calls `valueCommitAction` with `reason: "platform"`, unless the field already shows the text to which it is reset. If a reset must not be saved, check `details.reason` in your action.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'The server HTML is the input with its value. If the user types before hydration, the text is kept. If the field still has the focus at hydration, the text is a draft and is committed as usual. Otherwise it is committed once, with `reason: "platform"`. The same happens with a text that the browser restores after a reload.\n\n**Nothing is saved without JavaScript.** To save a text without it, use a form, which Enter submits:'
        }
      >
        <CodeBlock>{`<form action={rename}><input name="title" defaultValue={title} /></form>`}</CodeBlock>
      </BehaviourSection>

      <h3 id="forms">Forms</h3>
      <ul>
        <li>
          <strong>The form submits the text on screen</strong>, also a draft. The field has the{" "}
          <code>name</code> and the constraints itself, and there is no hidden input.
        </li>
        <li>
          <strong>Enter in a form</strong> first commits the text and then submits the form with it.
          The two are independent. The field has <code>data-pending</code> for its own save, and{" "}
          <code>Form.Submit</code> and the parts of the Field have it for the submission.
        </li>
        <li>
          <strong>
            Inside a <code>Field.Root</code>
          </strong>
          , the TextField takes the place of <code>Field.Control</code>. The label, the description
          and the error of the Field belong to it. <code>validate</code> runs with every key, and
          the first key removes a server error. <code>validate</code> also runs when the field goes
          back to the saved text.
        </li>
        <li>
          <strong>A textarea submits nothing.</strong> Its Ctrl+Enter or Cmd+Enter only commits (
          <a href="#submit-from-a-textarea">Submit a form from a textarea</a>).
        </li>
        <li>
          <strong>To submit the form when the user is done with the field</strong>, use{" "}
          <code>{"valueCommitAction={() => formRef.current?.requestSubmit()}"}</code>.
        </li>
      </ul>
      <h4 id="submit-from-a-textarea">Submit a form from a textarea</h4>
      <p>
        To submit a form with Ctrl+Enter or Cmd+Enter in a textarea, add one handler to the form. It
        works for every textarea in it, also for one that is not a TextField. A TextField commits
        first, because the event reaches the field before the form.
      </p>
      <p>
        Do not skip events whose default is prevented, because the TextField prevents this key. An{" "}
        <code>{"<input>"}</code> needs no handler, because Enter submits the form there.
      </p>
      <CodeBlock>{`<Form.Root
  action={post}
  onKeyDown={(event) => {
    const { isComposing, keyCode } = event.nativeEvent;
    if (!(event.target instanceof HTMLTextAreaElement) || isComposing || keyCode === 229) return;
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) event.currentTarget.requestSubmit();
  }}
>`}</CodeBlock>

      <h3 id="styling">Styling</h3>
      <CodeBlock language="css">{`/* Reads as text until it is used; as wide as its content. */
.title { field-sizing: content; min-inline-size: 4ch; border: 1px solid transparent; font: inherit; }
.title:hover, .title:focus-visible { border-color: var(--border); }
.title:not(:focus) { text-overflow: ellipsis; }
.title[data-pending] { color: var(--muted); }
.title[data-unsaved] { border-color: var(--warning); }   /* decoration: say it in words too */
/* A spinner next to it: an input has no pseudo-elements, so the wrapper draws it. */
.cell:has(.title[data-pending])::after { content: ""; /* spinner */ }`}</CodeBlock>
      <p>
        If you remove the border, show in another way that the text can be edited, at least with a
        hover style and a focus style.
      </p>

      <h3 id="recipes">Recipes</h3>
      <h4 id="keep-the-text">Keep the text and say it is not saved</h4>
      <p>
        This is the recommended pattern. Put the field in a Field, call{" "}
        <code>keepDraft(message)</code> for the error that stays, and show a toast when the save
        fails.
      </p>
      <Example file="TextFieldNotes.tsx" css="text-field.css">
        <TextFieldNotes />
      </Example>
      <h4 id="roll-back">Roll back and say why</h4>
      <CodeBlock>{`<TextField
  value={title}
  aria-describedby="title-error"
  valueCommitAction={async (next) => {
    const result = await rename(id, next);
    if (result.ok) startTransition(() => setTitle(next));   // after an await: re-wrap
    else startTransition(() => setError(result.message));   // not adopted: the old title returns
  }}
/>
<p id="title-error" role="alert">{error}</p>`}</CodeBlock>
    </DocPage>
  );
}
