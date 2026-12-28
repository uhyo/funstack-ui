"use client";
import { startTransition, useState } from "react";
import { useFormStatus } from "react-dom";
import { Dialog } from "@funstack/ui/dialog";
import { DemoActionErrors } from "./DemoActionErrors.js";
import { sleep } from "./fake-api.js";

function SaveButton() {
  // React's form channel. The Form part only observes it; nothing in the library reports it as
  // its own pending state.
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="demo-button demo-primary" value="save">
      {pending && <span className="demo-spinner" aria-hidden />}
      Save
    </button>
  );
}

// Dialog.Form with a function `action` is a Form.Root: it runs the action and closes the
// dialog once the action has settled, with the submitter's value as returnValue. A name
// containing "fail" makes the save reject: the dialog stays open with the typed name, and the
// ActionErrorProvider inside the Popup (in DemoActionErrors) shows the message.
export function DialogProfile() {
  const [name, setName] = useState("Ada Lovelace");
  return (
    <>
      <Dialog.Root defaultOpen={false}>
        <Dialog.Trigger className="demo-button">Edit profile</Dialog.Trigger>
        <Dialog.Popup className="demo-dialog" initialFocus="[name=name]">
          <Dialog.Title>Edit profile</Dialog.Title>
          <Dialog.Description>
            Type a name containing &quot;fail&quot; to see a rejected save.
          </Dialog.Description>
          <DemoActionErrors>
            <Dialog.Form
              className="demo-dialog-form"
              action={async (formData) => {
                const next = String(formData.get("name") ?? "");
                await sleep(900);
                if (next.toLowerCase().includes("fail")) {
                  throw new Error(`The server rejected the name "${next}".`);
                }
                // After an await: wrap the update yourself (React limitation).
                startTransition(() => setName(next));
              }}
            >
              <label>
                Name <input name="name" defaultValue={name} />
              </label>
              <div className="demo-dialog-actions">
                <Dialog.Close className="demo-button" value="cancel">
                  Cancel
                </Dialog.Close>
                <SaveButton />
              </div>
            </Dialog.Form>
          </DemoActionErrors>
        </Dialog.Popup>
      </Dialog.Root>
      <output className="demo-readout">
        saved name: <strong>{name}</strong>
      </output>
    </>
  );
}
