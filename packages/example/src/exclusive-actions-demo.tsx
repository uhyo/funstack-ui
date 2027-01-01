import { useState } from "react";
import { AlertDialog } from "@funstack/ui/alert-dialog";
import { Button } from "@funstack/ui/button";
import { ExclusiveActions } from "@funstack/ui/exclusive-actions";
import { DemoActionErrors } from "./shared/DemoActionErrors.js";
import { fakeSave } from "./shared/fake-backend.js";
import { Demo } from "./shared/Demo.js";
import "./button-demo.css";

const save = (label: string, fail = false) =>
  fakeSave("exclusive-actions", label, { ms: 1500, fail });

/** Approve, Reject and a failing one: only one runs; the unrelated save does not prolong it. */
function Review() {
  const [status, setStatus] = useState("waiting");
  return (
    <section>
      <h3>Approve or Reject</h3>
      <p>
        Click two of the first three quickly: only the first runs, and the others are disabled until
        it has settled. The slow save is outside the group.
      </p>
      <DemoActionErrors>
        <ExclusiveActions>
          <Button className="btn" action={() => save("approve").then(() => setStatus("approved"))}>
            Approve
          </Button>{" "}
          <Button className="btn" action={() => save("reject").then(() => setStatus("rejected"))}>
            Reject
          </Button>{" "}
          <Button className="btn" action={() => save("escalate", true)}>
            Escalate (fails)
          </Button>
        </ExclusiveActions>{" "}
        <Button className="btn" action={() => fakeSave("exclusive-actions", "slow", { ms: 5000 })}>
          Slow save
        </Button>{" "}
        <output>{status}</output>
      </DemoActionErrors>
    </section>
  );
}

function InDialog() {
  return (
    <section>
      <h3>In a dialog</h3>
      <p>
        Cancel has no action, so it closes the dialog while another button runs. Open it again
        meanwhile: the other button is still disabled.
      </p>
      <ExclusiveActions>
        <AlertDialog.Root>
          <AlertDialog.Trigger className="btn">Leave the page…</AlertDialog.Trigger>
          <AlertDialog.Popup>
            <AlertDialog.Title>Unsaved changes</AlertDialog.Title>
            <AlertDialog.Description>Save the draft, or delete it?</AlertDialog.Description>
            <AlertDialog.Cancel className="btn">Cancel</AlertDialog.Cancel>{" "}
            <AlertDialog.Action className="btn" action={() => save("delete the draft")}>
              Delete
            </AlertDialog.Action>{" "}
            <AlertDialog.Action className="btn" action={() => save("save the draft")}>
              Save
            </AlertDialog.Action>
          </AlertDialog.Popup>
        </AlertDialog.Root>
      </ExclusiveActions>
    </section>
  );
}

export function ExclusiveActionsDemo() {
  return (
    <Demo title="ExclusiveActions">
      <Review />
      <InDialog />
    </Demo>
  );
}
