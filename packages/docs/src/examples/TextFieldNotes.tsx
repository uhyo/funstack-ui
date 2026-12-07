"use client";
import { useState } from "react";
import { Field } from "@funstack/ui/field";
import { TextField } from "@funstack/ui/text-field";
import { toast } from "@funstack/ui/toast";
import { sleep } from "./fake-api.js";

// Keep the text: write some notes and leave the field or press Ctrl+Enter / Cmd+Enter (Enter is a
// new line). With "Make the save fail" on, the notes stay as typed and are marked unsaved. A toast
// says so now; the field's error says so when you come back. Ctrl+Enter / Cmd+Enter tries again,
// Escape gives up and shows the saved notes.
export function TextFieldNotes() {
  const [fail, setFail] = useState(false);

  async function saveNotes(_next: string): Promise<{ ok: boolean }> {
    await sleep(800);
    return { ok: !fail };
  }

  return (
    <div className="demo-stack">
      <label className="demo-field">
        <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
        Make the save fail
      </label>
      <Field.Root name="notes" className="demo-fieldset">
        <Field.Label className="demo-text-label">Notes</Field.Label>
        <TextField
          className="demo-text-notes"
          render={<textarea rows={4} />}
          defaultValue="Call the printer about the cover."
          valueCommitAction={async (next, details) => {
            const result = await saveNotes(next);
            if (!result.ok) {
              // Now: the save usually fails after the user has left the field.
              toast({ type: "error", title: "Could not save your notes" });
              // Later: the field keeps the text, and this is its error until they edit,
              // retry or press Escape.
              details.keepDraft("Not saved. Press Ctrl+Enter (Cmd+Enter) to try again.");
            }
          }}
        />
        <Field.Error className="demo-field-error" />
      </Field.Root>
    </div>
  );
}
