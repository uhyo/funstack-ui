"use client";
import { useState } from "react";
import { Button } from "@funstack/ui/button";
import { ExclusiveActions } from "@funstack/ui/exclusive-actions";
import { fakeSave } from "./fake-api.js";

// Click Approve and then Reject at once: only Approve runs. Reject is disabled until the promise of
// Approve has settled, and keeps the focus if it had it.
export function ExclusiveActionsReview() {
  const [status, setStatus] = useState("Waiting for review");

  return (
    <div className="demo-row">
      <ExclusiveActions>
        <Button
          className="demo-btn demo-btn-primary"
          action={async () => {
            await fakeSave("the approval", { ms: 1500 });
            setStatus("Approved");
          }}
        >
          {({ pending }) => (pending ? "Approving…" : "Approve")}
        </Button>
        <Button
          className="demo-btn"
          action={async () => {
            await fakeSave("the rejection", { ms: 1500 });
            setStatus("Rejected");
          }}
        >
          {({ pending }) => (pending ? "Rejecting…" : "Reject")}
        </Button>
      </ExclusiveActions>
      <output className="demo-readout">{status}</output>
    </div>
  );
}
