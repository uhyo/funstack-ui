"use client";
import { startTransition, useState } from "react";
import { useFormStatus } from "react-dom";
import { Field } from "@funstack/ui/field";
import { Listbox } from "@funstack/ui/listbox";
import { fakeSave } from "./fake-api.js";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="demo-button demo-primary">
      {pending && <span className="demo-spinner" aria-hidden />}
      Save
    </button>
  );
}

// Single selection inside a Field: `required` means a plan is selected. A hidden validity element
// blocks the submit while nothing is; the message is `Field.Error`'s and focus lands on the List,
// which hands it to an option. Picking the selected option does nothing. The form posts one
// `plan` entry.
export function ListboxPlanForm() {
  const [posted, setPosted] = useState<string | null>(null);
  return (
    <form
      className="demo-stack"
      action={async (formData) => {
        await fakeSave("the plan");
        const plan = String(formData.get("plan"));
        startTransition(() => setPosted(plan));
      }}
    >
      <Field.Root name="plan" required className="demo-stack">
        <Field.Label className="demo-field">Plan</Field.Label>
        <Listbox.Root>
          <Listbox.List className="demo-listbox demo-listbox-single">
            <Listbox.Group>
              <Listbox.GroupLabel className="demo-listbox-group-label">Personal</Listbox.GroupLabel>
              <Listbox.Option value="free" className="demo-listbox-option">
                Free
              </Listbox.Option>
              <Listbox.Option value="pro" className="demo-listbox-option">
                Pro
              </Listbox.Option>
            </Listbox.Group>
            <Listbox.Group>
              <Listbox.GroupLabel className="demo-listbox-group-label">Business</Listbox.GroupLabel>
              <Listbox.Option value="team" className="demo-listbox-option">
                Team
              </Listbox.Option>
              <Listbox.Option value="enterprise" className="demo-listbox-option">
                Enterprise
              </Listbox.Option>
            </Listbox.Group>
          </Listbox.List>
        </Listbox.Root>
        <Field.Description className="demo-description">Type a letter to jump.</Field.Description>
        <Field.Error className="demo-field-error" />
      </Field.Root>
      <div className="demo-row">
        <SubmitButton />
        <button type="reset" className="demo-button">
          Reset
        </button>
      </div>
      <output className="demo-readout">
        posted: <code>{posted === null ? "(nothing yet)" : JSON.stringify(posted)}</code>
      </output>
    </form>
  );
}
