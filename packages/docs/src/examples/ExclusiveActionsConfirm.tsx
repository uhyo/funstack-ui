"use client";
import { useOptimistic, useRef, useState } from "react";
import { AlertDialog } from "@funstack/ui/alert-dialog";
import { Button } from "@funstack/ui/button";
import { ExclusiveActions } from "@funstack/ui/exclusive-actions";
import { fakeSave } from "./fake-api.js";

// Delete asks in a dialog and waits for the answer. The dialog has an ExclusiveActions of its own:
// without it, the running Delete would disable the Confirm button that it waits for.
export function ExclusiveActionsConfirm() {
  const [status, setStatus] = useState("1 record");
  // Not useState: its update would show only when the action has ended, so the dialog would not open.
  const [asking, setAsking] = useOptimistic(false);
  const answer = useRef<(yes: boolean) => void>(undefined);

  const askUser = () => {
    setAsking(true);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
    });
  };

  return (
    <div className="demo-row">
      <ExclusiveActions>
        <Button
          className="demo-btn"
          action={async () => {
            if (!(await askUser())) return;
            await fakeSave("the deletion", { ms: 1200 });
            setStatus("Deleted");
          }}
        >
          {({ pending }) => (pending ? "Deleting…" : "Delete")}
        </Button>
        <Button
          className="demo-btn"
          action={async () => {
            await fakeSave("the archive", { ms: 1200 });
            setStatus("Archived");
          }}
        >
          Archive
        </Button>

        <ExclusiveActions>
          <AlertDialog.Root
            open={asking}
            openChangeAction={(open) => {
              setAsking(open);
              // Cancel and Escape. After Confirm, the answer is already given.
              if (!open) answer.current?.(false);
            }}
          >
            <AlertDialog.Popup className="demo-dialog">
              <AlertDialog.Title>Delete the record?</AlertDialog.Title>
              <AlertDialog.Description>This cannot be undone.</AlertDialog.Description>
              <div className="demo-dialog-actions">
                <AlertDialog.Cancel className="demo-btn">Cancel</AlertDialog.Cancel>
                <AlertDialog.Action className="demo-btn" action={() => answer.current?.(true)}>
                  Confirm
                </AlertDialog.Action>
              </div>
            </AlertDialog.Popup>
          </AlertDialog.Root>
        </ExclusiveActions>
      </ExclusiveActions>
      <output className="demo-readout">{status}</output>
    </div>
  );
}
